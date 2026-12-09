import type { EntityManager } from "typeorm";
import type { EventBus } from "@/shared/events";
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
