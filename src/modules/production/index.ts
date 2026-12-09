import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { makeProductionHandlers } from "./application/handlers";
import { makeProduction, type MoveInput } from "./application/production";
import type { BoardFilters } from "./domain/board";
import type { Stage } from "./domain/print-job";
import { typeormPrintJobRepository } from "./infra/print-job.repository";

export { productionSchemas } from "./infra/production.schema";
export {
  CAN_FAIL,
  STAGES,
  STAGE_LABELS,
  ProductionError,
  isStage,
  nextStage,
  type PrintJob,
  type Stage,
} from "./domain/print-job";
export { calibrationCutSvg, calibrationPrintSvg } from "./domain/calibration";
export {
  boardSearchParams,
  parseBoardFilters,
  type BoardFilters,
} from "./domain/board";
export {
  IMPRESSAO_CONCLUIDA,
  IMPRESSAO_INICIADA,
  type ImpressaoConcluidaV1,
  type ImpressaoIniciadaV1,
} from "./events";

const production = makeProduction({
  repository: typeormPrintJobRepository,
  events: outboxEventBus,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Quadro de produção (colunas por etapa), filtrável por material e tamanho. */
export const getProductionBoard = (actor: CurrentUser, filters: BoardFilters) =>
  production.board(actor, filters);

/** Itens na fila de impressão por etapa (painel do /adm). */
export const countPrintQueue = (actor: CurrentUser) =>
  production.queueCounts(actor);

/** Trabalhos de impressão de um pedido (detalhe no /adm/pedidos). */
export const listOrderPrintJobs = (actor: CurrentUser, orderId: string) =>
  production.listForOrder(actor, orderId);

/** Leva o item para a etapa seguinte. ADMIN ou OPERADOR_PRODUCAO. */
export const advancePrintJob = (
  actor: CurrentUser,
  input: MoveInput & { to: Stage },
) => production.advance(actor, input);

/** Registra FALHA com motivo; o item volta para a fila. */
export const failPrintJob = (
  actor: CurrentUser,
  input: MoveInput & { reason: string },
) => production.fail(actor, input);

/**
 * A impressão do pedido começou (algum item saiu da fila ou falhou)? Leitura
 * síncrona para o cancelamento (N10: livre só até entrar em impressão).
 */
export const hasPrintingStarted = async (orderId: string) =>
  typeormPrintJobRepository.hasStarted(
    (await getDataSource()).manager,
    orderId,
  );

/** Handlers de `pedido.faturado` (cria os print_jobs) e `pedido.cancelado`. */
export const productionHandlers = (): EventHandler[] =>
  makeProductionHandlers({
    repository: typeormPrintJobRepository,
  }) as EventHandler[];
