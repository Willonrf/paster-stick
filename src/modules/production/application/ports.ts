import type { EntityManager } from "typeorm";
import type { CurrentUser } from "@/modules/identity";
import type { EventBus } from "@/shared/events";
import type { FileStorage } from "@/shared/storage";
import type {
  BatchSheet,
  BatchStatus,
  PrintBatch,
  SheetMargins,
} from "../domain/batch";
import type { BoardFilters } from "../domain/board";
import type { PrintJob, Stage, StageChange } from "../domain/print-job";

export type NewPrintJob = Pick<
  PrintJob,
  | "orderId"
  | "orderNumber"
  | "sku"
  | "productName"
  | "format"
  | "size"
  | "material"
  | "quantity"
> & { position: number };

export interface PrintJobRepository {
  /** Cria os trabalhos do pedido; os que já existem (mesma posição) são ignorados. */
  insertMany(manager: EntityManager, jobs: NewPrintJob[]): Promise<number>;
  find(manager: EntityManager, id: string): Promise<PrintJob | null>;
  /** Trava os trabalhos do pedido (FOR UPDATE): conclusões em série. */
  lockOrder(manager: EntityManager, orderId: string): Promise<PrintJob[]>;
  /** Grava etapa e falhas se `version` ainda for a lida; false = conflito. */
  update(manager: EntityManager, job: PrintJob): Promise<boolean>;
  appendHistory(
    manager: EntityManager,
    jobId: string,
    changes: StageChange[],
  ): Promise<void>;
  /** Em produção + concluídos desde `doneSince`, filtrados por material e tamanho. */
  board(
    manager: EntityManager,
    filters: BoardFilters,
    doneSince: Date,
  ): Promise<PrintJob[]>;
  listByOrder(manager: EntityManager, orderId: string): Promise<PrintJob[]>;
  /** Algum item já saiu da fila ou falhou (a impressão começou)? */
  hasStarted(manager: EntityManager, orderId: string): Promise<boolean>;
  /** Itens na fila (não concluídos nem cancelados) por etapa. */
  countActiveByStage(
    manager: EntityManager,
  ): Promise<Partial<Record<Stage, number>>>;
  /** Marca como cancelados os itens ainda não concluídos; devolve os afetados. */
  cancelOrder(
    manager: EntityManager,
    orderId: string,
    at: Date,
  ): Promise<PrintJob[]>;
}

export type RecordAuditLog = (
  manager: EntityManager,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  },
) => Promise<void>;

export interface ProductionDeps {
  repository: PrintJobRepository;
  events: EventBus;
  recordAuditLog: RecordAuditLog;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}

/** Arquivo de impressão de um SKU (arte da curadoria). */
export interface PrintSource {
  kind: "PNG" | "PDF";
  key: string;
  cutKey: string | null;
}

export interface BatchRepository {
  /** NA_FILA, fora de lote e não cancelados, mais antigos primeiro. */
  pending(manager: EntityManager, filters: BoardFilters): Promise<PrintJob[]>;
  /** Trava os itens (FOR UPDATE) para montar o lote. */
  lockJobs(manager: EntityManager, ids: readonly string[]): Promise<PrintJob[]>;
  insert(
    manager: EntityManager,
    batch: {
      material: string;
      sheets: BatchSheet[];
      margins: SheetMargins;
      createdBy: string;
    },
  ): Promise<{ id: string; number: number }>;
  /** Põe os itens no lote (version + 1). */
  assign(
    manager: EntityManager,
    jobIds: readonly string[],
    batchId: string,
  ): Promise<void>;
  find(manager: EntityManager, id: string): Promise<PrintBatch | null>;
  /** Itens que estão no lote agora (os que falharam já saíram). */
  jobsOf(manager: EntityManager, batchId: string): Promise<PrintJob[]>;
  /** Novo status se `version` ainda for a vista; false = conflito. */
  updateStatus(
    manager: EntityManager,
    batch: PrintBatch,
    status: BatchStatus,
  ): Promise<boolean>;
  setFiles(
    manager: EntityManager,
    id: string,
    files: { pdfKey: string; cutKeys: string[]; at: Date },
  ): Promise<void>;
  list(manager: EntityManager, limit: number): Promise<PrintBatch[]>;
  /** Número de cada lote (quadro: "Lote #n"). */
  numbers(
    manager: EntityManager,
    ids: readonly string[],
  ): Promise<Map<string, number>>;
}

/** Monta o PDF (decodifica os PNG e embute em tamanho real). */
export interface BatchPdfRenderer {
  render(input: {
    pages: { content: string }[];
    /** Nome do XObject → PNG e o maior lado em pixels que vale guardar. */
    images: Map<string, { png: Uint8Array; maxPx: number }>;
  }): Promise<Uint8Array>;
}

export interface ProductionSettingsRepository {
  sheet(manager: EntityManager): Promise<SheetMargins>;
  saveSheet(manager: EntityManager, margins: SheetMargins): Promise<void>;
}

export interface BatchDeps {
  repository: BatchRepository;
  settings: ProductionSettingsRepository;
  /** Arquivo de impressão de cada SKU (null: produto da casa ou sem arquivo). */
  sources: (
    skus: readonly string[],
  ) => Promise<Map<string, PrintSource | null>>;
  readFile: (key: string) => Promise<Uint8Array>;
  storage: () => FileStorage;
  renderer: () => Promise<BatchPdfRenderer>;
  /** Avança um item dentro da transação do lote (production). */
  advanceJob: (
    manager: EntityManager,
    actor: CurrentUser,
    jobId: string,
    to: Stage,
  ) => Promise<unknown>;
  materialLabel: (material: string) => string;
  events: EventBus;
  recordAuditLog: RecordAuditLog;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}
