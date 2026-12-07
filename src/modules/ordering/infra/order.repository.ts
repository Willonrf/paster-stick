import { In, LessThan } from "typeorm";
import type { Order } from "../domain/order";
import { AWAITING_PAYMENT, SOLD } from "../domain/status";
import type { OrderRepository } from "../application/ports";
import {
  OrderItemSchema,
  OrderSchema,
  OrderStatusHistorySchema,
  type OrderItemRow,
  type OrderRow,
} from "./ordering.schema";

function toOrder(row: OrderRow, items: OrderItemRow[]): Order {
  return {
    id: row.id,
    number: row.number,
    customerId: row.customerId,
    customerEmail: row.customerEmail,
    customerName: row.customerName,
    status: row.status,
    subtotalCents: row.subtotalCents,
    discountCents: row.discountCents,
    shippingCents: row.shippingCents,
    totalCents: row.totalCents,
    couponCode: row.couponCode,
    shippingService: row.shippingService,
    shippingDays: row.shippingDays,
    address: row.shippingAddress,
    paymentMethod: row.paymentMethod,
    paymentId: row.paymentId,
    expiresAt: row.expiresAt,
    paidAt: row.paidAt,
    createdAt: row.createdAt,
    version: row.version,
    items: items.map((i) => ({
      sku: i.sku,
      productId: i.productId,
      productName: i.productName,
      size: i.size,
      material: i.material,
      unitPriceCents: i.unitPriceCents,
      quantity: i.quantity,
      discountCents: i.discountCents,
      totalCents: i.totalCents,
      artistId: i.artistId,
      commissionBps: i.commissionBps,
    })),
  };
}

export const typeormOrderRepository: OrderRepository = {
  async insert(manager, order) {
    const { items, address, ...fields } = order;
    const { identifiers } = await manager.insert(OrderSchema, {
      ...fields,
      shippingAddress: address,
      status: "CRIADO",
    });
    const id = identifiers[0].id as string;
    await manager.insert(
      OrderItemSchema,
      items.map((item, position) => ({ ...item, orderId: id, position })),
    );
    return (await this.find(manager, id))!;
  },

  async find(manager, id) {
    const row = await manager.findOneBy(OrderSchema, { id });
    if (!row) return null;
    const items = await manager.find(OrderItemSchema, {
      where: { orderId: id },
      order: { position: "ASC" },
    });
    return toOrder(row, items);
  },

  async update(manager, order) {
    const result = await manager
      .createQueryBuilder()
      .update(OrderSchema)
      .set({
        status: order.status,
        paymentId: order.paymentId,
        paidAt: order.paidAt,
        version: () => "version + 1",
      })
      .where("id = :id AND version = :version", {
        id: order.id,
        version: order.version,
      })
      .execute();
    return result.affected === 1;
  },

  async appendHistory(manager, orderId, change) {
    await manager.insert(OrderStatusHistorySchema, {
      orderId,
      fromStatus: change.from,
      toStatus: change.to,
      actorId: change.actorId,
      reason: change.reason,
      at: change.at,
    });
  },

  async history(manager, orderId) {
    const rows = await manager.find(OrderStatusHistorySchema, {
      where: { orderId },
      order: { at: "ASC", id: "ASC" },
    });
    return rows.map((r) => ({
      from: r.fromStatus,
      to: r.toStatus,
      actorId: r.actorId,
      reason: r.reason,
      at: r.at,
    }));
  },

  async listByCustomer(manager, customerId) {
    const rows: {
      id: string;
      number: number;
      status: Order["status"];
      total_cents: number;
      quantity: string;
      created_at: Date;
    }[] = await manager.query(
      `SELECT o.id, o.number, o.status, o.total_cents, o.created_at,
              (SELECT sum(quantity) FROM order_items i WHERE i.order_id = o.id) AS quantity
       FROM orders o WHERE o.customer_id = $1
       ORDER BY o.created_at DESC LIMIT 100`,
      [customerId],
    );
    return rows.map((r) => ({
      id: r.id,
      number: r.number,
      status: r.status,
      totalCents: r.total_cents,
      quantity: Number(r.quantity),
      createdAt: r.created_at,
    }));
  },

  async findExpired(manager, before) {
    const rows = await manager.find(OrderSchema, {
      select: { id: true },
      where: { status: In([...AWAITING_PAYMENT]), expiresAt: LessThan(before) },
      order: { expiresAt: "ASC" },
      take: 100,
    });
    return rows.map((r) => r.id);
  },

  async topProductIds(manager, since, limit) {
    const rows: { product_id: string }[] = await manager.query(
      `SELECT i.product_id FROM order_items i JOIN orders o ON o.id = i.order_id
       WHERE o.status = ANY($1) AND o.paid_at >= $2
       GROUP BY i.product_id ORDER BY sum(i.quantity) DESC, i.product_id
       LIMIT $3`,
      [SOLD, since, limit],
    );
    return rows.map((r) => r.product_id);
  },
};
