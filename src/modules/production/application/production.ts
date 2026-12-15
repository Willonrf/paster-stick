import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { NewEvent } from "@/shared/events";
import type { BoardFilters } from "../domain/board";
import {
  ProductionError,
  STAGES,
  advance,
  fail,
  type PrintJob,
  type Stage,
  type StageChange,
} from "../domain/print-job";
import {
  IMPRESSAO_CONCLUIDA,
  IMPRESSAO_INICIADA,
  type ImpressaoConcluidaV1,
  type ImpressaoIniciadaV1,
} from "../events";
import type { ProductionDeps } from "./ports";

/** Só a empresa move etapas; clientes e artistas apenas visualizam (pelo pedido). */
const STAFF = ["ADMIN", "OPERADOR_PRODUCAO"] as const;

/** Concluídos aparecem no quadro por um dia (conferência do turno). */
const DONE_VISIBLE_HOURS = 24;

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export interface MoveInput {
  jobId: string;
  /** Versão que a pessoa viu no quadro (concorrência otimista). */
  version: number;
}

export function makeProduction(deps: ProductionDeps) {
  const { repository, read, write } = deps;
  const clock = deps.now ?? (() => new Date());

  /**
   * Carrega o trabalho com os do pedido travados (conclusões em série, para
   * a última saber que é a última) e confere a versão vista na tela.
   */
  async function load(manager: EntityManager, input: MoveInput) {
    if (!isUuid(input.jobId)) throw new ProductionError("Item não encontrado.");
    const job = await repository.find(manager, input.jobId);
    if (!job) throw new ProductionError("Item não encontrado.");
    const siblings = await repository.lockOrder(manager, job.orderId);
    const locked = siblings.find((j) => j.id === job.id)!;
    if (locked.version !== input.version) {
      throw new ProductionError(
        "Este item foi movido por outra pessoa. Recarregue o quadro.",
      );
    }
    return { job: locked, siblings };
  }

  async function save(
    manager: EntityManager,
    actor: CurrentUser,
    before: PrintJob,
    after: PrintJob,
    changes: StageChange[],
    action: string,
  ) {
    if (!(await repository.update(manager, after))) {
      throw new ProductionError(
        "Este item foi movido por outra pessoa. Recarregue o quadro.",
      );
    }
    await repository.appendHistory(manager, after.id, changes);
    await deps.recordAuditLog(manager, {
      actorId: actor.id,
      action,
      entityType: "print_job",
      entityId: after.id,
      before: { stage: before.stage, failureCount: before.failureCount },
      after: {
        stage: after.stage,
        failureCount: after.failureCount,
        reason: changes[0].reason,
      },
    });
  }

  async function step(
    manager: EntityManager,
    actor: CurrentUser,
    job: PrintJob,
    siblings: PrintJob[],
    to: Stage,
  ) {
    const at = clock();
    const { job: moved, changes } = advance(job, to, {
      actorId: actor.id,
      at,
    });
    await save(
      manager,
      actor,
      job,
      moved,
      changes,
      "production.etapa_avancada",
    );
    const events: NewEvent[] = [];
    if (to === "IMPRIMINDO") {
      const payload: ImpressaoIniciadaV1 = {
        printJobId: job.id,
        orderId: job.orderId,
        orderNumber: job.orderNumber,
        actorId: actor.id,
      };
      events.push({
        type: IMPRESSAO_INICIADA,
        version: 1,
        aggregateId: job.orderId,
        payload,
      });
    }
    if (to === "CONCLUIDO") {
      const payload: ImpressaoConcluidaV1 = {
        printJobId: job.id,
        orderId: job.orderId,
        orderNumber: job.orderNumber,
        actorId: actor.id,
        orderCompleted: siblings.every(
          (j) => j.id === job.id || j.stage === "CONCLUIDO",
        ),
      };
      events.push({
        type: IMPRESSAO_CONCLUIDA,
        version: 1,
        aggregateId: job.orderId,
        payload,
      });
    }
    await deps.events.publish(manager, events);
    return { ...moved, version: moved.version + 1 };
  }

  return {
    async board(actor: CurrentUser, filters: BoardFilters) {
      authorize(actor, STAFF);
      const since = new Date(
        clock().getTime() - DONE_VISIBLE_HOURS * 3_600_000,
      );
      const jobs = await repository.board(await read(), filters, since);
      return STAGES.map((stage) => ({
        stage,
        jobs: jobs.filter((j) => j.stage === stage),
      }));
    },

    /** Itens na fila de impressão por etapa (painel do /adm). */
    async queueCounts(actor: CurrentUser) {
      authorize(actor, STAFF);
      return repository.countActiveByStage(await read());
    },

    async listForOrder(actor: CurrentUser, orderId: string) {
      authorize(actor, STAFF);
      if (!isUuid(orderId)) return [];
      return repository.listByOrder(await read(), orderId);
    },

    /** Avança para a etapa seguinte; publica início e conclusão para o pedido. */
    async advance(actor: CurrentUser, input: MoveInput & { to: Stage }) {
      authorize(actor, STAFF);
      return write(async (manager) => {
        const { job, siblings } = await load(manager, input);
        if (job.batchId) {
          throw new ProductionError(
            "Este item está num lote de impressão: mova pelo lote.",
          );
        }
        return step(manager, actor, job, siblings, input.to);
      });
    },

    /**
     * Avança um item dentro da transação de quem chama (lote): trava o
     * pedido, confere a etapa e publica os eventos. Sem checar a versão vista
     * (quem move é o lote, com a versão dele).
     */
    async advanceInBatch(
      manager: EntityManager,
      actor: CurrentUser,
      jobId: string,
      to: Stage,
    ) {
      const job = await repository.find(manager, jobId);
      if (!job) throw new ProductionError("Item não encontrado.");
      const siblings = await repository.lockOrder(manager, job.orderId);
      const locked = siblings.find((j) => j.id === jobId)!;
      return step(manager, actor, locked, siblings, to);
    },

    /** FALHA com motivo: o item volta para a fila (reimpressão). */
    async fail(actor: CurrentUser, input: MoveInput & { reason: string }) {
      authorize(actor, STAFF);
      return write(async (manager) => {
        const { job } = await load(manager, input);
        const { job: failed, changes } = fail(job, input.reason, {
          actorId: actor.id,
          at: clock(),
        });
        await save(
          manager,
          actor,
          job,
          failed,
          changes,
          "production.falha_registrada",
        );
        return { ...failed, version: failed.version + 1 };
      });
    },
  };
}
