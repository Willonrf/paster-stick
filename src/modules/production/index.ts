import { recordAuditLog } from "@/modules/audit";
import { MATERIAL_LABELS, getArtworksBySku } from "@/modules/catalog";
import { getArtworkPrintFiles } from "@/modules/curation";
import type { SheetMargins } from "./domain/batch";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { storageFromEnv } from "@/shared/storage";
import { makeBatches } from "./application/batches";
import type { PrintSource } from "./application/ports";
import { makeProductionHandlers } from "./application/handlers";
import { makeProduction, type MoveInput } from "./application/production";
import type { BoardFilters } from "./domain/board";
import type { Stage } from "./domain/print-job";
import {
  typeormBatchRepository,
  typeormProductionSettingsRepository,
} from "./infra/batch.repository";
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
  BATCH_ACTIONS,
  BATCH_STATUS_LABELS,
  MEDIA_SETTINGS,
  PRINT_BLOCKER_LABELS,
  DEFAULT_SHEET_MARGINS,
  SHEET,
  SHEET_LIMITS,
  SHEET_MARGIN_LABELS,
  nextBatchStatus,
  sheetArea,
  sheetCapacity,
  type BatchSheet,
  type PrintBatch,
  type SheetMargins,
} from "./domain/batch";
export type { BatchPlan, PendingItem } from "./application/batches";
export {
  boardSearchParams,
  parseBoardFilters,
  type BoardFilters,
} from "./domain/board";
export {
  IMPRESSAO_CONCLUIDA,
  IMPRESSAO_INICIADA,
  LOTE_MONTADO,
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

/** Arquivo de impressão de cada SKU: arte do produto (catalog) + derivados (curation). */
async function printSources(skus: readonly string[]) {
  const artworks = await getArtworksBySku(skus);
  const files = await getArtworkPrintFiles(
    [...artworks.values()].filter((id): id is string => !!id),
  );
  return new Map<string, PrintSource | null>(
    skus.map((sku) => {
      const artworkId = artworks.get(sku);
      return [sku, (artworkId && files.get(artworkId)) || null];
    }),
  );
}

const batches = makeBatches({
  repository: typeormBatchRepository,
  settings: typeormProductionSettingsRepository,
  sources: (skus) => printSources(skus),
  readFile: (key) => storageFromEnv().read(key),
  storage: () => storageFromEnv(),
  // sharp só no worker (quem gera os arquivos)
  renderer: async () =>
    (await import("./infra/sharp-pdf-renderer")).sharpPdfRenderer,
  advanceJob: (manager, actor, jobId, to) =>
    production.advanceInBatch(manager, actor, jobId, to),
  materialLabel: (m) => MATERIAL_LABELS[m as keyof typeof MATERIAL_LABELS] ?? m,
  events: outboxEventBus,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Checklist do lote: itens na fila, fora de lote, com o que impede cada um. */
export const listPendingPrints = (actor: CurrentUser, filters: BoardFilters) =>
  batches.pending(actor, filters);

/** Prévia das folhas do lote (nada é gravado). */
export const previewPrintBatch = (actor: CurrentUser, jobIds: string[]) =>
  batches.preview(actor, jobIds);

/** Monta o lote com os itens marcados; o worker gera o PDF e o corte. */
export const assemblePrintBatch = (actor: CurrentUser, jobIds: string[]) =>
  batches.assemble(actor, jobIds);

export const listPrintBatches = (actor: CurrentUser) => batches.list(actor);

/** Margens da folha de impressão (/adm/producao/folha). */
export const getSheetMargins = (actor: CurrentUser) =>
  batches.sheetMargins(actor);

/** Só ADMIN: muda as margens da folha (próximos lotes), com auditoria. */
export const updateSheetMargins = (actor: CurrentUser, next: SheetMargins) =>
  batches.updateSheetMargins(actor, next);

export const getPrintBatch = (actor: CurrentUser, id: string) =>
  batches.get(actor, id);

/** Número do lote de cada item (quadro de produção). */
export const getBatchNumbers = (actor: CurrentUser, ids: string[]) =>
  batches.numbers(actor, ids);

/** Próximo status do lote, movendo os itens dele. */
export const advancePrintBatch = (
  actor: CurrentUser,
  input: { id: string; version: number },
) => batches.advance(actor, input);

/** PDF de impressão ou arquivo de corte de uma folha do lote. */
export const readPrintBatchFile = (
  actor: CurrentUser,
  id: string,
  name: string,
) => batches.file(actor, id, name);

/** Handlers de `pedido.faturado` (cria os print_jobs), `pedido.cancelado` e `lote.montado`. */
export const productionHandlers = (): EventHandler[] => [
  ...(makeProductionHandlers({
    repository: typeormPrintJobRepository,
  }) as EventHandler[]),
  ...(batches.handlers() as EventHandler[]),
];
