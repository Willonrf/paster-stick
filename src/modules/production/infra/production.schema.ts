import { EntitySchema } from "typeorm";
import {
  BATCH_STATUSES,
  type BatchSheet,
  type BatchStatus,
  type SheetMargins,
} from "../domain/batch";
import { STAGES, type Stage } from "../domain/print-job";

export interface PrintJobRow {
  id: string;
  orderId: string;
  orderNumber: number;
  position: number;
  sku: string;
  productName: string;
  format: string;
  size: string;
  material: string;
  quantity: number;
  stage: Stage;
  failureCount: number;
  lastFailureReason: string | null;
  createdAt: Date;
  updatedAt: Date;
  completedAt: Date | null;
  canceledAt: Date | null;
  batchId: string | null;
  version: number;
}

export interface PrintBatchRow {
  id: string;
  number: number;
  material: string;
  status: BatchStatus;
  sheets: BatchSheet[];
  margins: SheetMargins | null;
  pdfKey: string | null;
  cutKeys: string[];
  filesAt: Date | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

export interface PrintJobHistoryRow {
  id: string;
  printJobId: string;
  fromStage: string | null;
  toStage: string;
  actorId: string | null;
  reason: string | null;
  at: Date;
}

const stageList = STAGES.map((s) => `'${s}'`).join(", ");

export const PrintJobSchema = new EntitySchema<PrintJobRow>({
  name: "PrintJob",
  tableName: "print_jobs",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    // Referência ao pedido só por id; o resto é cópia do item faturado
    orderId: { type: "uuid", name: "order_id" },
    orderNumber: { type: "integer", name: "order_number" },
    position: { type: "smallint" },
    sku: { type: "text" },
    productName: { type: "text", name: "product_name" },
    // Trabalhos anteriores ao formato (N6) eram todos quadrados
    format: { type: "text", default: "QUADRADO" },
    size: { type: "text" },
    material: { type: "text" },
    quantity: { type: "integer" },
    stage: { type: "text", default: "NA_FILA" },
    failureCount: { type: "integer", name: "failure_count", default: 0 },
    lastFailureReason: {
      type: "text",
      name: "last_failure_reason",
      nullable: true,
    },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
    completedAt: { type: "timestamptz", name: "completed_at", nullable: true },
    // Pedido cancelado antes da impressão (saga de compensação)
    canceledAt: { type: "timestamptz", name: "canceled_at", nullable: true },
    // Lote de impressão em que está (etapa 14); a falha devolve à fila sem lote
    batchId: { type: "uuid", name: "batch_id", nullable: true },
    version: { type: "integer", default: 1 },
  },
  checks: [
    { name: "CHK_print_jobs_stage", expression: `"stage" IN (${stageList})` },
    {
      name: "CHK_print_jobs_values",
      expression: `"quantity" >= 1 AND "failure_count" >= 0`,
    },
  ],
  uniques: [
    // Idempotência do handler de pedido.faturado: um trabalho por item
    { name: "UQ_print_jobs_order_item", columns: ["orderId", "position"] },
  ],
  indices: [
    { name: "IDX_print_jobs_board", columns: ["stage", "material", "size"] },
    { name: "IDX_print_jobs_batch", columns: ["batchId"] },
  ],
});

export const PrintJobHistorySchema = new EntitySchema<PrintJobHistoryRow>({
  name: "PrintJobHistory",
  tableName: "print_job_history",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    printJobId: { type: "uuid", name: "print_job_id" },
    fromStage: { type: "text", name: "from_stage", nullable: true },
    toStage: { type: "text", name: "to_stage" },
    actorId: { type: "text", name: "actor_id", nullable: true },
    reason: { type: "text", nullable: true },
    at: { type: "timestamptz" },
  },
  relations: {
    printJob: {
      type: "many-to-one",
      target: "PrintJob",
      joinColumn: { name: "print_job_id" },
      onDelete: "RESTRICT",
    },
  } as never,
  indices: [
    { name: "IDX_print_job_history_job", columns: ["printJobId", "at"] },
  ],
});

const batchStatusList = BATCH_STATUSES.map((s) => `'${s}'`).join(", ");

export const PrintBatchSchema = new EntitySchema<PrintBatchRow>({
  name: "PrintBatch",
  tableName: "print_batches",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    number: { type: "integer", generated: "increment", unique: true },
    material: { type: "text" },
    status: { type: "text", default: "MONTADO" },
    // Montagem das folhas (posições em mm na A4)
    sheets: { type: "jsonb" },
    // Margens da folha usadas na montagem (null: as do padrão, lotes antigos)
    margins: { type: "jsonb", nullable: true },
    pdfKey: { type: "text", name: "pdf_key", nullable: true },
    cutKeys: { type: "text", name: "cut_keys", array: true, default: "{}" },
    filesAt: { type: "timestamptz", name: "files_at", nullable: true },
    createdBy: { type: "text", name: "created_by" },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
    version: { type: "integer", default: 1 },
  },
  checks: [
    {
      name: "CHK_print_batches_status",
      expression: `"status" IN (${batchStatusList})`,
    },
  ],
});

export interface ProductionSettingsRow {
  id: number;
  sheet: SheetMargins;
}

/** Configuração da produção (uma linha só): margens da folha de impressão. */
export const ProductionSettingsSchema = new EntitySchema<ProductionSettingsRow>(
  {
    name: "ProductionSettings",
    tableName: "production_settings",
    columns: {
      id: { type: "smallint", primary: true },
      sheet: { type: "jsonb" },
    },
    checks: [
      { name: "CHK_production_settings_single_row", expression: `"id" = 1` },
    ],
  },
);

export const productionSchemas = [
  PrintJobSchema,
  PrintJobHistorySchema,
  PrintBatchSchema,
  ProductionSettingsSchema,
];
