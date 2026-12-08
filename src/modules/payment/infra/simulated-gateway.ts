import type { GatewayPayment, PaymentGateway } from "../application/ports";
import type { PaymentStatus } from "../domain/payment";

/** Tokens de cartão aceitos pelo gateway simulado. */
export const SIMULATED_CARD_TOKENS = {
  approved: "simulado-aprovado",
  rejected: "simulado-recusado",
} as const;

export interface SimulatedGateway extends PaymentGateway {
  /** Muda o status como se o cliente pagasse (ou o Pix vencesse). */
  setStatus(providerPaymentId: string, status: PaymentStatus): void;
}

/**
 * Fake em memória do gateway: desenvolvimento sem credenciais, testes e E2E
 * (Pix simulado). Guarda os pagamentos no processo e repete a resposta para a
 * mesma chave de idempotência, como o Mercado Pago.
 */
export function createSimulatedGateway(): SimulatedGateway {
  const payments = new Map<string, GatewayPayment>();
  const byKey = new Map<string, string>();
  let sequence = 0;

  function create(
    key: string,
    payment: Omit<GatewayPayment, "providerPaymentId" | "raw">,
  ) {
    const existing = byKey.get(key);
    if (existing) return structuredClone(payments.get(existing)!);
    // Mesmo formato dos ids de order do Mercado Pago (ORD…), aceito pelo webhook
    const providerPaymentId = `ORDSIM${Date.now()}${String(++sequence).padStart(4, "0")}`;
    const created = { ...payment, providerPaymentId, raw: { simulated: true } };
    payments.set(providerPaymentId, created);
    byKey.set(key, providerPaymentId);
    return structuredClone(created);
  }

  return {
    provider: "simulado",
    async createPix(input) {
      return create(input.idempotencyKey, {
        orderId: input.orderId,
        method: "PIX",
        status: "PENDENTE",
        statusDetail: "waiting_transfer",
        amountCents: input.amountCents,
        installments: null,
        // Formato de um Pix copia e cola, sem valor fora deste ambiente
        pixCode: `00020101021226800014br.gov.bcb.pix2558simulado.pasterstick.local/${input.orderId}5204000053039865802BR5912PASTER STICK6009SAO PAULO6304SIMU`,
        expiresAt: input.expiresAt,
      });
    },
    async createCard(input) {
      const approved = input.card.token === SIMULATED_CARD_TOKENS.approved;
      return create(input.idempotencyKey, {
        orderId: input.orderId,
        method: "CARTAO",
        status: approved ? "APROVADO" : "RECUSADO",
        statusDetail: approved ? "accredited" : "insufficient_amount",
        amountCents: input.amountCents,
        installments: input.card.installments,
        pixCode: null,
        expiresAt: null,
      });
    },
    async getPayment(id) {
      const payment = payments.get(id);
      if (!payment) throw new Error(`Pagamento simulado ${id} não existe`);
      return structuredClone(payment);
    },
    async cancel(local) {
      const payment = payments.get(local.providerPaymentId);
      // Cobrança de outro processo (Next.js × worker): responde com os dados locais
      if (!payment) {
        return {
          ...local,
          status: "CANCELADO",
          statusDetail: "canceled_transaction",
          installments: null,
          pixCode: null,
          expiresAt: null,
          raw: { simulated: true },
        };
      }
      if (payment.status === "PENDENTE") {
        payment.status = "CANCELADO";
        payment.statusDetail = "canceled_transaction";
      }
      return structuredClone(payment);
    },
    async refund(local) {
      const payment = payments.get(local.providerPaymentId);
      // Cobrança de outro processo (Next.js × worker): responde com os dados locais
      if (!payment) {
        return {
          ...local,
          status: "REEMBOLSADO",
          statusDetail: "refunded",
          installments: null,
          pixCode: null,
          expiresAt: null,
          raw: { simulated: true },
        };
      }
      if (payment.status === "APROVADO") {
        payment.status = "REEMBOLSADO";
        payment.statusDetail = "refunded";
      }
      return structuredClone(payment);
    },
    setStatus(id, status) {
      const payment = payments.get(id);
      if (!payment) throw new Error(`Pagamento simulado ${id} não existe`);
      payment.status = status;
      payment.statusDetail = status === "APROVADO" ? "accredited" : null;
    },
  };
}
