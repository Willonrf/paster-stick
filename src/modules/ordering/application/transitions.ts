import type { EntityManager } from "typeorm";
import type { EventBus, NewEvent } from "@/shared/events";
import { OrderConflictError, OrderError } from "../domain/errors";
import { transition, type Order } from "../domain/order";
import type { OrderStatus } from "../domain/status";
import {
  PEDIDO_CANCELADO,
  PEDIDO_FATURADO,
  PEDIDO_PAGO,
  PEDIDO_STATUS_ALTERADO,
  type PedidoCanceladoV1,
  type PedidoFaturadoV2,
  type PedidoPagoV1,
  type PedidoStatusAlteradoV1,
} from "../events";
import type { OrderRepository } from "./ports";
import { loggerFor } from "@/shared/log";

const log = loggerFor("ordering");

/**
 * Leva o pedido a `to` (validado pela máquina de estados), grava o histórico
 * e publica `pedido.status_alterado` na mesma transação.
 */
export async function changeStatus(
  deps: { repository: OrderRepository; events: EventBus },
  manager: EntityManager,
  order: Order,
  to: OrderStatus,
  context: {
    actorId: string | null;
    reason?: string | null;
    at: Date;
    /** Campos que mudam junto (ex.: paidAt e paymentId no PAGO). */
    patch?: Partial<
      Pick<Order, "paidAt" | "paymentId" | "invoice" | "trackingCode">
    >;
  },
): Promise<Order> {
  const { order: next, change } = transition(order, to, context);
  const updated = { ...next, ...context.patch };
  if (!(await deps.repository.update(manager, updated))) {
    throw new OrderConflictError(order.id);
  }
  await deps.repository.appendHistory(manager, order.id, change);
  // Dentro da transação: se ela desfizer, o erro sai logo depois no log
  log.info(
    {
      orderId: order.id,
      from: change.from,
      to,
      actor: context.actorId ? "usuario" : "sistema",
      actorId: context.actorId,
    },
    "pedido mudou de status",
  );
  const statusEvent: PedidoStatusAlteradoV1 = {
    orderId: order.id,
    number: order.number,
    customerId: order.customerId,
    email: order.customerEmail,
    name: order.customerName,
    from: change.from,
    to,
    reason: change.reason,
  };
  const events: NewEvent[] = [
    {
      type: PEDIDO_STATUS_ALTERADO,
      version: 1,
      aggregateId: order.id,
      payload: statusEvent,
    },
  ];
  if (to === "PAGO") {
    if (!updated.paymentId) throw new OrderError("Pagamento não informado.");
    const paid: PedidoPagoV1 = {
      orderId: order.id,
      number: order.number,
      customerId: order.customerId,
      totalCents: order.totalCents,
      couponCode: order.couponCode,
      paymentId: updated.paymentId,
    };
    events.push({
      type: PEDIDO_PAGO,
      version: 1,
      aggregateId: order.id,
      payload: paid,
    });
  }
  if (to === "FATURADO") {
    if (!updated.invoice) throw new OrderError("Nota fiscal não informada.");
    const invoiced: PedidoFaturadoV2 = {
      orderId: order.id,
      number: order.number,
      customerId: order.customerId,
      invoiceNumber: updated.invoice.number,
      items: order.items.map((item) => ({
        sku: item.sku,
        productId: item.productId,
        productName: item.productName,
        format: item.format,
        size: item.size,
        material: item.material,
        quantity: item.quantity,
        totalCents: item.totalCents,
        artistId: item.artistId,
        commissionBps: item.commissionBps,
      })),
    };
    events.push({
      type: PEDIDO_FATURADO,
      version: 2,
      aggregateId: order.id,
      payload: invoiced,
    });
  }
  if (to === "CANCELADO") {
    if (!context.actorId || !change.reason) {
      throw new OrderError("Cancelamento exige autor e motivo.");
    }
    const canceled: PedidoCanceladoV1 = {
      orderId: order.id,
      number: order.number,
      customerId: order.customerId,
      previousStatus: order.status,
      paid: order.paymentId !== null,
      totalCents: order.totalCents,
      couponCode: order.couponCode,
      reason: change.reason,
      actorId: context.actorId,
    };
    events.push({
      type: PEDIDO_CANCELADO,
      version: 1,
      aggregateId: order.id,
      payload: canceled,
    });
  }
  await deps.events.publish(manager, events);
  return { ...updated, version: updated.version + 1 };
}
