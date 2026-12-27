import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import {
  PEDIDO_CRIADO,
  PEDIDO_STATUS_ALTERADO,
  type PedidoStatusAlteradoV1,
} from "@/modules/ordering";
import type { DomainEvent, EventHandler } from "@/shared/events";
import { loggerFor } from "@/shared/log";
import {
  funnelDay,
  funnelReport,
  periodFirstDay,
  type FunnelStep,
} from "../domain/funnel";

const log = loggerFor("funnel");

export interface FunnelRepository {
  /** Soma 1 à etapa no dia (cria a linha se for a primeira). */
  increment(
    manager: EntityManager,
    day: string,
    step: FunnelStep,
  ): Promise<void>;
  /** Total de cada etapa de `firstDay` (AAAA-MM-DD) em diante. */
  totals(
    manager: EntityManager,
    firstDay: string,
  ): Promise<Partial<Record<FunnelStep, number>>>;
}

/** Status do pedido que fecham uma etapa (o pedido passa por eles uma vez só). */
const STATUS_STEPS: Partial<Record<string, FunnelStep>> = {
  AGUARDANDO_PAGAMENTO: "pagamento_gerado",
  PAGO: "pago",
};

export function makeFunnel(deps: {
  repository: FunnelRepository;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const clock = deps.now ?? (() => new Date());

  async function add(manager: EntityManager, step: FunnelStep, at: Date) {
    await deps.repository.increment(manager, funnelDay(at), step);
    log.info({ step }, "funil");
  }

  return {
    /**
     * Etapa vista no site (produto, carrinho, checkout). Roda depois da
     * resposta: falha aqui vira aviso no log, nunca erro para a pessoa.
     */
    async count(step: FunnelStep) {
      try {
        await deps.write((manager) => add(manager, step, clock()));
      } catch (error) {
        log.warn({ error, step }, "funil não contado");
      }
    },

    /**
     * Etapas do pedido, pelos eventos: uma vez por pedido (idempotente pela
     * fila), no dia em que o fato aconteceu.
     */
    handlers(): EventHandler[] {
      const supported = (event: DomainEvent) => {
        if (event.version !== 1) {
          throw new Error(`${event.type} v${event.version} não suportado`);
        }
      };
      return [
        {
          name: "funnel.pedido_criado",
          eventType: PEDIDO_CRIADO,
          async handle(event, manager) {
            supported(event);
            await add(manager, "pedido_criado", event.occurredAt);
          },
        },
        {
          name: "funnel.status_do_pedido",
          eventType: PEDIDO_STATUS_ALTERADO,
          async handle(event, manager) {
            supported(event);
            const { to } = event.payload as PedidoStatusAlteradoV1;
            const step = STATUS_STEPS[to];
            if (step) await add(manager, step, event.occurredAt);
          },
        },
      ];
    },

    /** Só ADMIN: o funil dos últimos `days` dias, com as taxas de passagem. */
    async summary(actor: CurrentUser, days: number) {
      authorize(actor, ["ADMIN"]);
      const totals = await deps.repository.totals(
        await deps.read(),
        periodFirstDay(days, clock()),
      );
      return funnelReport(totals);
    },
  };
}
