import type { EventHandler } from "@/shared/events";
import type { Mailer } from "@/shared/mail";
import { orderStatusEmail, paymentRejectedEmail } from "../domain/templates";
import type { NotificationLog } from "./ports";

/** Payload de `pedido.status_alterado` v1 (módulo ordering). */
interface PedidoStatusAlteradoV1 {
  orderId: string;
  number: number;
  customerId: string;
  email: string;
  name: string;
  to: string;
  reason: string | null;
}

/** Payload de `pagamento.recusado` v1 (módulo payment). */
interface PagamentoRecusadoV1 {
  orderId: string;
  orderNumber: number;
  customerId: string;
  email: string;
  name: string;
  status: string;
  statusDetail: string | null;
}

interface Deps {
  mailer: Mailer;
  log: NotificationLog;
  /** Endereço público do site, para o link do pedido. */
  siteUrl: string;
  /** Texto de recusa do cartão (regra do módulo payment). */
  rejectionMessage: (statusDetail: string | null) => string;
}

const orderUrl = (siteUrl: string, orderId: string) =>
  `${siteUrl.replace(/\/$/, "")}/clientzone/conta/pedidos/${orderId}`;

function assertV1(event: { type: string; version: number }) {
  if (event.version !== 1) {
    throw new Error(`${event.type} v${event.version} não suportado`);
  }
}

/** Um e-mail ao cliente a cada mudança de status do pedido. */
export function makeOrderStatusEmailHandler(
  deps: Deps,
): EventHandler<PedidoStatusAlteradoV1> {
  return {
    name: "notification.pedido_status",
    eventType: "pedido.status_alterado",
    async handle(event, manager) {
      assertV1(event);
      const p = event.payload;
      const email = orderStatusEmail({
        name: p.name,
        number: p.number,
        status: p.to,
        reason: p.reason,
        orderUrl: orderUrl(deps.siteUrl, p.orderId),
      });
      if (!email) return;
      const isNew = await deps.log.register(manager, {
        userId: p.customerId,
        eventId: event.id,
        channel: "email",
        template: `pedido_${p.to.toLowerCase()}`,
      });
      if (isNew) await deps.mailer.send({ to: p.email, ...email });
    },
  };
}

/** Cartão recusado: o cliente sabe na hora e pode tentar de novo. */
export function makePaymentRejectedEmailHandler(
  deps: Deps,
): EventHandler<PagamentoRecusadoV1> {
  return {
    name: "notification.pagamento_recusado",
    eventType: "pagamento.recusado",
    async handle(event, manager) {
      assertV1(event);
      const p = event.payload;
      // Pix cancelado por prazo vira o e-mail de pedido expirado
      if (p.status !== "RECUSADO") return;
      const isNew = await deps.log.register(manager, {
        userId: p.customerId,
        eventId: event.id,
        channel: "email",
        template: "pagamento_recusado",
      });
      if (!isNew) return;
      await deps.mailer.send({
        to: p.email,
        ...paymentRejectedEmail({
          name: p.name,
          number: p.orderNumber,
          message: deps.rejectionMessage(p.statusDetail),
          orderUrl: orderUrl(deps.siteUrl, p.orderId),
        }),
      });
    },
  };
}
