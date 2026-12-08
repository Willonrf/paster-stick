import { ShippingError } from "./errors";

/**
 * Envio do pedido. Com etiqueta comprada pelo sistema, passa por
 * NO_CARRINHO → PAGA → ETIQUETA_GERADA → ENVIADA (cada passo gravado, para
 * retomar sem pagar duas vezes). Com etiqueta comprada fora, nasce ENVIADA.
 */
export const SHIPMENT_STATUSES = [
  "NO_CARRINHO",
  "PAGA",
  "ETIQUETA_GERADA",
  "ENVIADA",
] as const;
export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export type LabelProvider = "melhor_envio" | "simulado" | "manual";

export interface Shipment {
  id: string;
  orderId: string;
  orderNumber: number;
  provider: LabelProvider;
  /** Id do envio no Melhor Envio (null no manual). */
  providerShipmentId: string | null;
  service: string;
  status: ShipmentStatus;
  /** Quanto a loja pagou pela etiqueta. */
  priceCents: number | null;
  labelUrl: string | null;
  trackingCode: string | null;
  shippedAt: Date | null;
  createdAt: Date;
}

/**
 * Código de rastreio digitado ou vindo da transportadora: Correios
 * (AA123456789BR) ou Melhor Envio (ME…BR). Maiúsculas, sem espaços.
 */
export function parseTrackingCode(value: string): string {
  const code = value.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{7,16}[A-Z]{2}$/.test(code)) {
    throw new ShippingError(
      "Código de rastreio inválido. Use o código da etiqueta, como AB123456789BR.",
    );
  }
  return code;
}

/** Página pública de rastreio (Correios e Melhor Envio). */
export const trackingUrl = (code: string) =>
  `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(code)}`;
