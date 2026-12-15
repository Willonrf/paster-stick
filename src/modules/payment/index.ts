import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { makePaymentHandlers } from "./application/handlers";
import { makePayments } from "./application/payments";
import type { CardData } from "./application/ports";
import { PaymentError } from "./domain/errors";
import { ordersAdapter } from "./infra/adapters";
import {
  currentGateway,
  isSimulated,
  lazyGateway,
} from "./infra/gateway-from-env";
import { recordAuditLog } from "@/modules/audit";
import { typeormPaymentRepository } from "./infra/payment.repository";
import { typeormPaymentSettingsRepository } from "./infra/payment-settings.repository";
import type { InstallmentSettings } from "./domain/payment";
import { handleWebhook } from "./infra/webhook";

export { paymentSchemas } from "./infra/payment.schema";
export { PaymentError } from "./domain/errors";
export {
  INSTALLMENTS_LIMIT,
  installmentsAllowed,
  installmentsLabel,
  PAYMENT_STATUS_LABELS,
  type InstallmentSettings,
  rejectionMessage,
  type Payment,
  type PaymentMethod,
  type PaymentStatus,
} from "./domain/payment";
export { SIMULATED_CARD_TOKENS } from "./infra/simulated-gateway";
export {
  PAGAMENTO_APROVADO,
  PAGAMENTO_CRIADO,
  PAGAMENTO_RECUSADO,
  PAGAMENTO_REEMBOLSADO,
  type PagamentoV1,
} from "./events";
export type { CardData } from "./application/ports";

const payments = makePayments({
  gateway: lazyGateway,
  orders: ordersAdapter,
  repository: typeormPaymentRepository,
  events: outboxEventBus,
  settings: typeormPaymentSettingsRepository,
  // Embrulhada: os módulos se carregam em ciclo (registro de entidades)
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Regra de parcelamento do cartão (/adm/pagamentos). */
export const getInstallmentSettings = () => payments.installmentSettings();

/** Só ADMIN: muda a regra de parcelamento, com auditoria. */
export const updateInstallmentSettings = (
  actor: CurrentUser,
  next: InstallmentSettings,
) => payments.updateInstallmentSettings(actor, next);

/** Gera (ou reaproveita) o Pix do pedido do cliente. */
export const payWithPix = (
  user: CurrentUser,
  orderId: string,
  deviceId: string | null = null,
) => payments.payWithPix(user, orderId, deviceId);

/** Paga com o token do Card Payment Brick (dado de cartão nunca chega aqui). */
export const payWithCard = (
  user: CurrentUser,
  orderId: string,
  card: CardData,
  deviceId: string | null = null,
) => payments.payWithCard(user, orderId, card, deviceId);

/** Handlers do worker: cancela cobranças pendentes de pedido já pago. */
export const paymentHandlers = (): EventHandler[] =>
  makePaymentHandlers({
    cancelOtherPending: (orderId, paymentId) =>
      payments.cancelOtherPending(orderId, paymentId),
    compensateCanceledOrder: (orderId) =>
      payments.compensateCanceledOrder(orderId),
  }) as EventHandler[];

export const listOrderPayments = (user: CurrentUser, orderId: string) =>
  payments.listForOrder(user, orderId);

/** Pagamentos do pedido para a equipe (/adm), com reembolsos. */
export const listOrderPaymentsForStaff = (user: CurrentUser, orderId: string) =>
  payments.listForStaff(user, orderId);

/** Webhook do Mercado Pago: devolve o status HTTP da resposta. */
export const handlePaymentWebhook = (request: {
  url: string;
  headers: Headers;
  body: unknown;
}) =>
  handleWebhook(request, {
    secret: process.env.MP_WEBHOOK_SECRET,
    sync: (id) => payments.sync(id),
  });

/** "simulado" sem credenciais do Mercado Pago (desenvolvimento e E2E). */
export const paymentMode = () =>
  isSimulated(currentGateway()) ? "simulado" : "mercado_pago";

/**
 * Só no gateway simulado: o cliente "paga" o Pix pendente do pedido, e o
 * registro segue o mesmo caminho do webhook (consulta + eventos).
 */
export async function simulatePixPaid(user: CurrentUser, orderId: string) {
  const gateway = currentGateway();
  if (!isSimulated(gateway)) {
    throw new PaymentError("Simulação disponível só no ambiente de teste.");
  }
  const pix = (await payments.listForOrder(user, orderId)).find(
    (p) => p.method === "PIX" && p.status === "PENDENTE",
  );
  if (!pix) throw new PaymentError("Não há Pix pendente neste pedido.");
  gateway.setStatus(pix.providerPaymentId, "APROVADO");
  return payments.sync(pix.providerPaymentId);
}
