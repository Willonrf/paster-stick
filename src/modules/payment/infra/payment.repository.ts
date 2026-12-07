import { MoreThanOrEqual } from "typeorm";
import type { PaymentRepository } from "../application/ports";
import type { Payment } from "../domain/payment";
import { PaymentSchema, type PaymentRow } from "./payment.schema";

const toPayment = (row: PaymentRow): Payment => ({
  id: row.id,
  orderId: row.orderId,
  customerId: row.customerId,
  provider: row.provider,
  providerPaymentId: row.providerPaymentId,
  method: row.method,
  status: row.status,
  statusDetail: row.statusDetail,
  amountCents: row.amountCents,
  installments: row.installments,
  pixCode: row.pixCode,
  expiresAt: row.expiresAt,
  createdAt: row.createdAt,
});

export const typeormPaymentRepository: PaymentRepository = {
  async lockOrInsert(manager, { raw, ...payment }) {
    const { raw: inserted } = await manager
      .createQueryBuilder()
      .insert()
      .into(PaymentSchema)
      .values({ ...payment, rawPayload: raw })
      .orIgnore()
      .returning("id")
      .execute();
    const row = await manager
      .createQueryBuilder(PaymentSchema, "p")
      .where("p.provider = :provider AND p.providerPaymentId = :id", {
        provider: payment.provider,
        id: payment.providerPaymentId,
      })
      .setLock("pessimistic_write")
      .getOneOrFail();
    return { payment: toPayment(row), inserted: inserted.length > 0 };
  },

  async updateStatus(manager, id, { raw, ...change }) {
    await manager.update(PaymentSchema, { id }, { ...change, rawPayload: raw });
  },

  async listByOrder(manager, orderId) {
    const rows = await manager.find(PaymentSchema, {
      where: { orderId },
      order: { createdAt: "DESC" },
    });
    return rows.map(toPayment);
  },

  countByOrder: (manager, orderId, method) =>
    manager.count(PaymentSchema, { where: { orderId, method } }),

  countRecentByCustomer: (manager, customerId, method, since) =>
    manager.count(PaymentSchema, {
      where: { customerId, method, createdAt: MoreThanOrEqual(since) },
    }),
};
