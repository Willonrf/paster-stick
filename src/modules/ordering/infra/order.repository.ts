import { randomUUID } from "node:crypto";
import { In, LessThan } from "typeorm";
import { fieldCipherFromEnv } from "@/shared/crypto";
import { orderNumberQuery } from "../domain/admin-filters";
import type { Order } from "../domain/order";
import {
  AWAITING_PAYMENT,
  FINISHED,
  SOLD,
  type OrderStatus,
} from "../domain/status";
import type { OrderRepository } from "../application/ports";
import {
  OrderItemSchema,
  OrderSchema,
  OrderStatusHistorySchema,
  type OrderItemRow,
  type OrderRow,
} from "./ordering.schema";

/** O cifrado só abre na linha do próprio pedido. */
export const documentContext = (orderId: string) =>
  `orders:${orderId}:buyer_document`;

function buyerOf(row: OrderRow): Order["buyer"] {
  if (!row.buyerDocumentEnc || !row.buyerPhone) return null;
  return {
    document: fieldCipherFromEnv().decrypt(
      row.buyerDocumentEnc,
      documentContext(row.id),
    ),
    phone: row.buyerPhone,
  };
}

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
    buyer: buyerOf(row),
    paymentMethod: row.paymentMethod,
    paymentId: row.paymentId,
    expiresAt: row.expiresAt,
    paidAt: row.paidAt,
    invoice:
      row.invoiceNumber && row.invoiceKey && row.invoicedAt
        ? {
            number: row.invoiceNumber,
            key: row.invoiceKey,
            issuedAt: row.invoicedAt,
          }
        : null,
    trackingCode: row.trackingCode,
    createdAt: row.createdAt,
    version: row.version,
    items: items.map((i) => ({
      sku: i.sku,
      productId: i.productId,
      productName: i.productName,
      format: i.format,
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
  async insert(manager, order, checkoutKey) {
    const { items, address, buyer, ...fields } = order;
    // O id nasce aqui: o CPF é cifrado com ele como dado associado
    const orderId = randomUUID();
    // ON CONFLICT DO NOTHING: o índice único (cliente, chave) faz o reenvio
    // concorrente esperar a primeira transação e não gravar nada
    const { raw } = await manager
      .createQueryBuilder()
      .insert()
      .into(OrderSchema)
      .values({
        ...fields,
        id: orderId,
        shippingAddress: address,
        buyerDocumentEnc: buyer
          ? fieldCipherFromEnv().encrypt(
              buyer.document,
              documentContext(orderId),
            )
          : null,
        buyerPhone: buyer?.phone ?? null,
        status: "CRIADO",
        checkoutKey,
      })
      .orIgnore()
      .returning("id")
      .execute();
    if (raw.length === 0) return null;
    const id = raw[0].id as string;
    await manager.insert(
      OrderItemSchema,
      items.map((item, position) => ({ ...item, orderId: id, position })),
    );
    return (await this.find(manager, id))!;
  },

  async findByCheckoutKey(manager, customerId, checkoutKey) {
    const row = await manager.findOne(OrderSchema, {
      select: { id: true },
      where: { customerId, checkoutKey },
    });
    return row ? this.find(manager, row.id) : null;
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
        invoiceNumber: order.invoice?.number ?? null,
        invoiceKey: order.invoice?.key ?? null,
        invoicedAt: order.invoice?.issuedAt ?? null,
        trackingCode: order.trackingCode,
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
      delivered_at: Date | null;
    }[] = await manager.query(
      `SELECT o.id, o.number, o.status, o.total_cents, o.created_at,
              (SELECT sum(quantity) FROM order_items i WHERE i.order_id = o.id) AS quantity,
              (SELECT max(h.at) FROM order_status_history h
                WHERE h.order_id = o.id AND h.to_status = 'ENTREGUE') AS delivered_at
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
      deliveredAt: r.delivered_at,
    }));
  },

  async listForAdmin(manager, filters, pageSize) {
    const where: string[] = [];
    const params: unknown[] = [];
    const number = orderNumberQuery(filters.query);
    if (number !== null) {
      params.push(number);
      where.push(`o.number = $${params.length}`);
    } else if (filters.query) {
      params.push(`%${filters.query.replace(/[\\%_]/g, "\\$&")}%`);
      where.push(
        `(o.customer_name ILIKE $${params.length} OR o.customer_email ILIKE $${params.length})`,
      );
    }
    // A contagem por status ignora o filtro de status (são os atalhos)
    const base = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const counts: { status: Order["status"]; count: string }[] =
      await manager.query(
        `SELECT o.status, count(*) AS count FROM orders o ${base} GROUP BY o.status`,
        params,
      );
    if (filters.status) {
      params.push(filters.status);
      where.push(`o.status = $${params.length}`);
    }
    const filtered = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const [{ total }]: { total: string }[] = await manager.query(
      `SELECT count(*) AS total FROM orders o ${filtered}`,
      params,
    );
    params.push(pageSize, (filters.page - 1) * pageSize);
    const rows: {
      id: string;
      number: number;
      status: Order["status"];
      total_cents: number;
      quantity: string;
      created_at: Date;
      customer_name: string;
      customer_email: string;
      payment_method: Order["paymentMethod"];
    }[] = await manager.query(
      `SELECT o.id, o.number, o.status, o.total_cents, o.created_at,
              o.customer_name, o.customer_email, o.payment_method,
              (SELECT sum(quantity) FROM order_items i WHERE i.order_id = o.id) AS quantity
       FROM orders o ${filtered}
       ORDER BY o.created_at DESC, o.number DESC
       LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params,
    );
    return {
      total: Number(total),
      byStatus: Object.fromEntries(
        counts.map((c) => [c.status, Number(c.count)]),
      ),
      rows: rows.map((r) => ({
        id: r.id,
        number: r.number,
        status: r.status,
        totalCents: r.total_cents,
        quantity: Number(r.quantity),
        createdAt: r.created_at,
        customerName: r.customer_name,
        customerEmail: r.customer_email,
        paymentMethod: r.payment_method,
      })),
    };
  },

  async invoiceKeyInUse(manager, key) {
    return manager.existsBy(OrderSchema, { invoiceKey: key });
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

  async salesSince(manager, since) {
    const [row]: { revenue: string; orders: string; items: string }[] =
      await manager.query(
        `SELECT COALESCE(SUM(o.total_cents), 0) AS revenue,
                count(*) AS orders,
                COALESCE(SUM((SELECT SUM(i.quantity) FROM order_items i WHERE i.order_id = o.id)), 0) AS items
           FROM orders o
          WHERE o.status = ANY($1) AND o.paid_at >= $2`,
        [SOLD, since],
      );
    return {
      revenueCents: Number(row.revenue),
      orders: Number(row.orders),
      items: Number(row.items),
    };
  },

  async hasOpenOrders(manager, customerId) {
    const rows: unknown[] = await manager.query(
      `SELECT 1 FROM orders WHERE customer_id = $1 AND NOT (status = ANY($2)) LIMIT 1`,
      [customerId, FINISHED],
    );
    return rows.length > 0;
  },

  async lastBuyer(manager, customerId) {
    const row = await manager.findOne(OrderSchema, {
      where: { customerId },
      order: { createdAt: "DESC" },
    });
    return row ? buyerOf(row) : null;
  },

  async anonymizeCustomer(manager, customerId, email) {
    await manager.query(
      `UPDATE orders SET customer_email = $2, buyer_document_enc = NULL, buyer_phone = NULL
       WHERE customer_id = $1
         AND (customer_email <> $2 OR buyer_document_enc IS NOT NULL OR buyer_phone IS NOT NULL)`,
      [customerId, email],
    );
    // Endereços guardados na conta (L2) saem de vez
    await manager.query(`DELETE FROM saved_addresses WHERE customer_id = $1`, [
      customerId,
    ]);
  },

  async countByStatus(manager) {
    const rows: { status: OrderStatus; count: string }[] = await manager.query(
      `SELECT status, count(*) AS count FROM orders GROUP BY status`,
    );
    return Object.fromEntries(rows.map((r) => [r.status, Number(r.count)]));
  },
};
