import type { BasisPoints, Cents } from "@/shared/money";
import { OrderError } from "./errors";
import type { Invoice } from "./invoice";
import { AWAITING_PAYMENT, canTransition, type OrderStatus } from "./status";

export type PaymentMethod = "PIX" | "CARTAO";

/** Prazo para pagar (Pix expira junto); depois o pedido expira. */
export const PAYMENT_WINDOW_MINUTES = 30;
/** Folga antes de expirar: um Pix pago no último segundo ainda chega pelo webhook. */
export const EXPIRATION_GRACE_MINUTES = 5;

export const UFS = [
  "AC",
  "AL",
  "AM",
  "AP",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MG",
  "MS",
  "MT",
  "PA",
  "PB",
  "PE",
  "PI",
  "PR",
  "RJ",
  "RN",
  "RO",
  "RR",
  "RS",
  "SC",
  "SE",
  "SP",
  "TO",
] as const;
export type Uf = (typeof UFS)[number];

/** Endereço de entrega: snapshot gravado no pedido. */
export interface ShippingAddress {
  recipient: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  state: Uf;
}

/**
 * Contato do comprador, pedido no checkout e enviado com a cobrança
 * (antifraude e qualidade da integração do Mercado Pago). CPF só os 11
 * dígitos, cifrado no banco; telefone com DDD (10 ou 11 dígitos).
 */
export interface BuyerContact {
  document: string;
  phone: string;
}

/** Item do pedido: snapshot do catálogo e do preço no momento da compra. */
export interface OrderItem {
  sku: string;
  productId: string;
  productName: string;
  /** Formato do produto (N6) na compra; com o tamanho, as medidas reais. */
  format: string;
  size: string;
  material: string;
  unitPriceCents: Cents;
  quantity: number;
  /** Parte do desconto total rateada para este item. */
  discountCents: Cents;
  /** Valor líquido: unitário × quantidade − desconto (base da comissão). */
  totalCents: Cents;
  artistId: string | null;
  commissionBps: BasisPoints | null;
}

export interface Order {
  id: string;
  number: number;
  customerId: string;
  customerEmail: string;
  customerName: string;
  status: OrderStatus;
  items: OrderItem[];
  subtotalCents: Cents;
  discountCents: Cents;
  shippingCents: Cents;
  totalCents: Cents;
  couponCode: string | null;
  shippingService: string;
  shippingDays: number;
  address: ShippingAddress;
  /** Nulo nos pedidos antigos e depois da exclusão da conta (LGPD). */
  buyer: BuyerContact | null;
  paymentMethod: PaymentMethod;
  /** Pagamento que confirmou o pedido (id do módulo payment). */
  paymentId: string | null;
  expiresAt: Date;
  paidAt: Date | null;
  /** NF-e registrada no /adm (PAGO → FATURADO). */
  invoice: Invoice | null;
  /** Código de rastreio (PRONTO_PARA_ENVIO → ENVIADO, vindo do shipping). */
  trackingCode: string | null;
  createdAt: Date;
  version: number;
}

export type NewOrder = Omit<
  Order,
  | "id"
  | "number"
  | "status"
  | "paymentId"
  | "paidAt"
  | "invoice"
  | "trackingCode"
  | "createdAt"
  | "version"
>;

export interface StatusChange {
  from: OrderStatus | null;
  to: OrderStatus;
  actorId: string | null;
  reason: string | null;
  at: Date;
}

/** Confere os invariantes de dinheiro do pedido antes de gravar. */
export function assertNewOrder(order: NewOrder): NewOrder {
  if (order.items.length === 0) throw new OrderError("O carrinho está vazio.");
  const sum = (pick: (i: OrderItem) => number) =>
    order.items.reduce((total, item) => total + pick(item), 0);
  for (const item of order.items) {
    if (
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.unitPriceCents < 0 ||
      item.discountCents < 0 ||
      item.totalCents !==
        item.unitPriceCents * item.quantity - item.discountCents ||
      item.totalCents < 0
    ) {
      throw new RangeError(`Item do pedido inválido: ${item.sku}`);
    }
  }
  if (
    order.subtotalCents !== sum((i) => i.unitPriceCents * i.quantity) ||
    order.discountCents !== sum((i) => i.discountCents) ||
    order.shippingCents < 0 ||
    order.totalCents !==
      order.subtotalCents - order.discountCents + order.shippingCents
  ) {
    throw new RangeError("Totais do pedido inconsistentes");
  }
  return order;
}

export const paymentDeadline = (createdAt: Date) =>
  new Date(createdAt.getTime() + PAYMENT_WINDOW_MINUTES * 60_000);

/** Pode receber pagamento agora? */
export const isPayable = (
  order: Pick<Order, "status" | "expiresAt">,
  now: Date,
) => AWAITING_PAYMENT.includes(order.status) && now < order.expiresAt;

/** Aplica a transição validada pela máquina de estados. */
export function transition(
  order: Order,
  to: OrderStatus,
  context: { actorId: string | null; reason?: string | null; at: Date },
): { order: Order; change: StatusChange } {
  if (!canTransition(order.status, to)) {
    throw new OrderError(
      `Transição inválida do pedido #${order.number}: ${order.status} → ${to}.`,
    );
  }
  return {
    order: { ...order, status: to },
    change: {
      from: order.status,
      to,
      actorId: context.actorId,
      reason: context.reason ?? null,
      at: context.at,
    },
  };
}

export const formatOrderNumber = (number: number) => `#${number}`;
