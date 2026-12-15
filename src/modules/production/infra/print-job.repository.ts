import { IsNull, MoreThanOrEqual, Not } from "typeorm";
import type { PrintJob, Stage } from "../domain/print-job";
import type { PrintJobRepository } from "../application/ports";
import {
  PrintJobHistorySchema,
  PrintJobSchema,
  type PrintJobRow,
} from "./production.schema";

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

export const typeormPrintJobRepository: PrintJobRepository = {
  async insertMany(manager, jobs) {
    if (jobs.length === 0) return 0;
    const { raw } = await manager
      .createQueryBuilder()
      .insert()
      .into(PrintJobSchema)
      .values(jobs)
      .orIgnore()
      .returning("id")
      .execute();
    return raw.length;
  },

  async find(manager, id) {
    const row = await manager.findOneBy(PrintJobSchema, { id });
    return row ? toJob(row) : null;
  },

  async lockOrder(manager, orderId) {
    const rows = await manager
      .createQueryBuilder(PrintJobSchema, "j")
      .where("j.orderId = :orderId", { orderId })
      .orderBy("j.position", "ASC")
      .setLock("pessimistic_write")
      .getMany();
    return rows.map(toJob);
  },

  async update(manager, job) {
    const result = await manager
      .createQueryBuilder()
      .update(PrintJobSchema)
      .set({
        stage: job.stage,
        failureCount: job.failureCount,
        lastFailureReason: job.lastFailureReason,
        completedAt: job.completedAt,
        batchId: job.batchId,
        version: () => "version + 1",
      })
      .where("id = :id AND version = :version", {
        id: job.id,
        version: job.version,
      })
      .execute();
    return result.affected === 1;
  },

  async appendHistory(manager, jobId, changes) {
    await manager.insert(
      PrintJobHistorySchema,
      changes.map((c) => ({
        printJobId: jobId,
        fromStage: c.from,
        toStage: c.to,
        actorId: c.actorId,
        reason: c.reason,
        at: c.at,
      })),
    );
  },

  async board(manager, filters, doneSince) {
    const narrow = {
      ...(filters.material && { material: filters.material }),
      ...(filters.size && { size: filters.size }),
    };
    const rows = await manager.find(PrintJobSchema, {
      where: [
        { ...narrow, stage: Not("CONCLUIDO"), canceledAt: IsNull() },
        {
          ...narrow,
          stage: "CONCLUIDO",
          completedAt: MoreThanOrEqual(doneSince),
          canceledAt: IsNull(),
        },
      ],
      // Mais antigos primeiro: a fila é por ordem de faturamento
      order: { createdAt: "ASC", orderNumber: "ASC", position: "ASC" },
      take: 500,
    });
    return rows.map(toJob);
  },

  async countActiveByStage(manager) {
    const rows: { stage: Stage; count: string }[] = await manager.query(
      `SELECT stage, count(*) AS count FROM print_jobs
        WHERE stage <> 'CONCLUIDO' AND canceled_at IS NULL GROUP BY stage`,
    );
    return Object.fromEntries(rows.map((r) => [r.stage, Number(r.count)]));
  },

  async hasStarted(manager, orderId) {
    return manager
      .createQueryBuilder(PrintJobSchema, "j")
      .where("j.orderId = :orderId", { orderId })
      .andWhere("(j.stage <> 'NA_FILA' OR j.failureCount > 0)")
      .getExists();
  },

  async cancelOrder(manager, orderId, at) {
    const jobs = (
      await typeormPrintJobRepository.lockOrder(manager, orderId)
    ).filter((j) => !j.canceledAt && j.stage !== "CONCLUIDO");
    if (jobs.length) {
      await manager
        .createQueryBuilder()
        .update(PrintJobSchema)
        .set({ canceledAt: at, version: () => "version + 1" })
        .whereInIds(jobs.map((j) => j.id))
        .execute();
    }
    return jobs.map((j) => ({ ...j, canceledAt: at, version: j.version + 1 }));
  },

  async listByOrder(manager, orderId) {
    const rows = await manager.find(PrintJobSchema, {
      where: { orderId },
      order: { position: "ASC" },
    });
    return rows.map(toJob);
  },
};
