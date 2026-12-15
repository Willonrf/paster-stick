import { PaymentError } from "./errors";
import type { Cents } from "@/shared/money";

export type PaymentMethod = "PIX" | "CARTAO";

export const PAYMENT_STATUSES = [
  "PENDENTE",
  "APROVADO",
  "RECUSADO",
  "CANCELADO",
  "REEMBOLSADO",
  "ESTORNADO",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

/** Como a equipe e o cliente leem o status do pagamento. */
export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  PENDENTE: "Pendente",
  APROVADO: "Aprovado",
  RECUSADO: "Recusado",
  CANCELADO: "Cancelado",
  REEMBOLSADO: "Reembolsado",
  ESTORNADO: "Estornado (contestação)",
};

/**
 * Parcelamento no cartão de crédito, configurado no /adm/pagamentos: até
 * `maxInstallments` vezes, sem parcela menor que `minInstallmentCents`
 * (null = sem mínimo). Débito é sempre à vista.
 */
export interface InstallmentSettings {
  maxInstallments: number;
  minInstallmentCents: number | null;
}

/** Limite do Mercado Pago no Brasil. */
export const INSTALLMENTS_LIMIT = 12;

export const DEFAULT_INSTALLMENT_SETTINGS: InstallmentSettings = {
  maxInstallments: 3,
  minInstallmentCents: null,
};

export function assertInstallmentSettings(settings: InstallmentSettings) {
  const { maxInstallments: max, minInstallmentCents: min } = settings;
  if (!Number.isInteger(max) || max < 1 || max > INSTALLMENTS_LIMIT) {
    throw new PaymentError(
      `O número de parcelas vai de 1 a ${INSTALLMENTS_LIMIT}.`,
    );
  }
  if (min !== null && (!Number.isInteger(min) || min < 1 || min > 100_000)) {
    throw new PaymentError(
      "A parcela mínima vai de R$ 0,01 a R$ 1.000,00 (ou fica em branco).",
    );
  }
}

/** "em até 3 vezes" ou "à vista" (texto da loja, a partir do máximo). */
export const installmentsLabel = (settings: InstallmentSettings) =>
  settings.maxInstallments > 1
    ? `em até ${settings.maxInstallments} vezes`
    : "à vista";

/** Quantas vezes o pedido pode ser parcelado (pelo menos 1). */
export function installmentsAllowed(
  settings: InstallmentSettings,
  totalCents: number,
  debit = false,
): number {
  if (debit) return 1;
  const byMinimum = settings.minInstallmentCents
    ? Math.floor(totalCents / settings.minInstallmentCents)
    : settings.maxInstallments;
  return Math.max(1, Math.min(settings.maxInstallments, byMinimum));
}

/**
 * Tentativas com cartão (contra teste de cartões roubados): por pedido e por
 * cliente na última hora. Recusas contam; quem passa do limite ainda paga com Pix.
 */
export const CARD_ATTEMPTS_PER_ORDER = 5;
export const CARD_ATTEMPTS_PER_HOUR = 10;

/**
 * Cartão de débito: o Brick informa `payment_type_id`; sem ele, vale a convenção
 * do Mercado Pago no Brasil (debvisa, debmaster, debelo…).
 */
export function isDebitCard(
  paymentMethodId: string,
  paymentTypeId?: string | null,
): boolean {
  if (paymentTypeId) return paymentTypeId === "debit_card";
  return paymentMethodId.startsWith("deb");
}

/** Nome e sobrenome para o gateway: o primeiro nome e o resto ("" se só um nome). */
export function splitName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const [firstName = "", ...rest] = fullName.trim().split(/\s+/);
  return { firstName, lastName: rest.join(" ") };
}

export interface Payment {
  id: string;
  orderId: string;
  customerId: string;
  provider: string;
  providerPaymentId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  statusDetail: string | null;
  amountCents: Cents;
  installments: number | null;
  /** Pix "copia e cola" (o QR Code é gerado a partir dele). */
  pixCode: string | null;
  expiresAt: Date | null;
  createdAt: Date;
}

export const PAGAMENTO_CRIADO = "pagamento.criado";
export const PAGAMENTO_APROVADO = "pagamento.aprovado";
export const PAGAMENTO_RECUSADO = "pagamento.recusado";
/** Pagamento aprovado devolvido: reembolso nosso, pelo painel ou chargeback. */
export const PAGAMENTO_REEMBOLSADO = "pagamento.reembolsado";

/**
 * Evento a publicar quando o status muda (nada se não mudou: webhooks repetidos
 * são idempotentes). Reembolso ou chargeback de um pagamento aprovado publica
 * `pagamento.reembolsado` (o pedido decide se vira REEMBOLSADO).
 */
export function statusEvent(
  previous: PaymentStatus | null,
  next: PaymentStatus,
):
  | typeof PAGAMENTO_APROVADO
  | typeof PAGAMENTO_RECUSADO
  | typeof PAGAMENTO_REEMBOLSADO
  | null {
  if (previous === next) return null;
  if (
    (next === "REEMBOLSADO" || next === "ESTORNADO") &&
    previous === "APROVADO"
  ) {
    return PAGAMENTO_REEMBOLSADO;
  }
  if (next === "APROVADO") return PAGAMENTO_APROVADO;
  if (
    (next === "RECUSADO" || next === "CANCELADO") &&
    previous !== "APROVADO"
  ) {
    return PAGAMENTO_RECUSADO;
  }
  return null;
}

/** Mensagem ao cliente para um cartão recusado (status_detail da API de Orders). */
export function rejectionMessage(detail: string | null): string {
  switch (detail) {
    case "insufficient_amount":
      return "Cartão sem limite suficiente. Tente outro cartão ou pague com Pix.";
    // Antifraude do Mercado Pago (cartão ou Pix): não é o emissor que recusa
    case "high_risk":
      return "O pagamento não passou na análise de segurança do Mercado Pago. Tente outra forma de pagamento.";
    case "bad_filled_card_data":
      return "Confira os dados do cartão (número, validade e código de segurança) e tente de novo.";
    default:
      return "Pagamento recusado pelo emissor do cartão. Tente outro cartão ou pague com Pix.";
  }
}
