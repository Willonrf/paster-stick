import { In, IsNull } from "typeorm";
import type {
  BatchRepository,
  ProductionSettingsRepository,
} from "../application/ports";
import { DEFAULT_SHEET_MARGINS, type PrintBatch } from "../domain/batch";
import type { PrintJob } from "../domain/print-job";
import {
  PrintBatchSchema,
  PrintJobSchema,
  ProductionSettingsSchema,
  type PrintBatchRow,
  type PrintJobRow,
} from "./production.schema";

const toBatch = (row: PrintBatchRow): PrintBatch => ({
  id: row.id,
  number: row.number,
  material: row.material,
  status: row.status,
  sheets: row.sheets,
  margins: row.margins ?? DEFAULT_SHEET_MARGINS,
  pdfKey: row.pdfKey,
  cutKeys: row.cutKeys,
  filesAt: row.filesAt,
  createdBy: row.createdBy,
  createdAt: row.createdAt,
  version: row.version,
});

const toJob = (row: PrintJobRow): PrintJob => ({
  id: row.id,
  orderId: row.orderId,
  orderNumber: row.orderNumber,
  sku: row.sku,
  productName: row.productName,
  format: row.format,
  size: row.size,
  material: row.material,
  quantity: row.quantity,
  stage: row.stage,
  failureCount: row.failureCount,
  lastFailureReason: row.lastFailureReason,
  createdAt: row.createdAt,
  completedAt: row.completedAt,
  canceledAt: row.canceledAt,
  batchId: row.batchId,
  version: row.version,
});

const ORDER = {
  createdAt: "ASC",
  orderNumber: "ASC",
  position: "ASC",
} as const;

export const typeormBatchRepository: BatchRepository = {
  async pending(manager, filters) {
    const rows = await manager.find(PrintJobSchema, {
      where: {
        stage: "NA_FILA",
        batchId: IsNull(),
        canceledAt: IsNull(),
        ...(filters.material && { material: filters.material }),
        ...(filters.size && { size: filters.size }),
      },
      order: ORDER,
      take: 300,
    });
    return rows.map(toJob);
  },

  async lockJobs(manager, ids) {
    if (ids.length === 0) return [];
    const rows = await manager
      .createQueryBuilder(PrintJobSchema, "j")
      .where("j.id IN (:...ids)", { ids })
      .orderBy("j.createdAt", "ASC")
      .addOrderBy("j.orderNumber", "ASC")
      .addOrderBy("j.position", "ASC")
      .setLock("pessimistic_write")
      .getMany();
    return rows.map(toJob);
  },

  async insert(manager, batch) {
    const { raw } = await manager
      .createQueryBuilder()
      .insert()
      .into(PrintBatchSchema)
      .values(batch)
      .returning(["id", "number"])
      .execute();
    return { id: raw[0].id, number: raw[0].number };
  },

  async assign(manager, jobIds, batchId) {
    await manager
      .createQueryBuilder()
      .update(PrintJobSchema)
      .set({ batchId, version: () => "version + 1" })
      .whereInIds([...jobIds])
      .execute();
  },

  async find(manager, id) {
    const row = await manager.findOneBy(PrintBatchSchema, { id });
    return row ? toBatch(row) : null;
  },

  async jobsOf(manager, batchId) {
    const rows = await manager.find(PrintJobSchema, {
      where: { batchId },
      order: ORDER,
    });
    return rows.map(toJob);
  },

  async updateStatus(manager, batch, status) {
    const result = await manager
      .createQueryBuilder()
      .update(PrintBatchSchema)
      .set({ status, version: () => "version + 1" })
      .where("id = :id AND version = :version", {
        id: batch.id,
        version: batch.version,
      })
      .execute();
    return result.affected === 1;
  },

  async setFiles(manager, id, files) {
    await manager.update(PrintBatchSchema, id, {
      pdfKey: files.pdfKey,
      cutKeys: files.cutKeys,
      filesAt: files.at,
    });
  },

  async list(manager, limit) {
    const rows = await manager.find(PrintBatchSchema, {
      order: { number: "DESC" },
      take: limit,
    });
    return rows.map(toBatch);
  },

  async numbers(manager, ids) {
    if (ids.length === 0) return new Map();
    const rows = await manager.find(PrintBatchSchema, {
      select: { id: true, number: true },
      where: { id: In([...ids]) },
    });
    return new Map(rows.map((r) => [r.id, r.number]));
  },
};

export const typeormProductionSettingsRepository: ProductionSettingsRepository =
  {
    async sheet(manager) {
      const row = await manager.findOneBy(ProductionSettingsSchema, { id: 1 });
      return row
        ? { ...DEFAULT_SHEET_MARGINS, ...row.sheet }
        : DEFAULT_SHEET_MARGINS;
    },

    async saveSheet(manager, sheet) {
      await manager.upsert(ProductionSettingsSchema, { id: 1, sheet }, ["id"]);
    },
  };
