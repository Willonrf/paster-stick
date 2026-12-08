/** Eventos publicados pelo módulo ordering (contratos versionados). */
import type { Cents } from "@/shared/money";
import type { PaymentMethod } from "./domain/order";
import type { OrderStatus } from "./domain/status";

export const PEDIDO_CRIADO = "pedido.criado";
export const PEDIDO_STATUS_ALTERADO = "pedido.status_alterado";
export const PEDIDO_PAGO = "pedido.pago";
export const PEDIDO_FATURADO = "pedido.faturado";
export const PEDIDO_CANCELADO = "pedido.cancelado";

export interface PedidoCriadoV1 {
  orderId: string;
  number: number;
  customerId: string;
  totalCents: Cents;
  paymentMethod: PaymentMethod;
}

/** Toda transição de status (o cliente recebe um e-mail para cada uma). */
export interface PedidoStatusAlteradoV1 {
  orderId: string;
  number: number;
  customerId: string;
  email: string;
  name: string;
  from: OrderStatus | null;
  to: OrderStatus;
  reason: string | null;
}

export interface PedidoPagoV1 {
  orderId: string;
  number: number;
  customerId: string;
  totalCents: Cents;
  /** Cupom aplicado no pedido (o uso é gravado pelo pricing). */
  couponCode: string | null;
  paymentId: string;
}

/**
 * Pago e com NF-e registrada: vira pedido de impressão (production cria um
 * print_job por item) e gera o crédito pendente do artista (payout).
 */
export interface PedidoFaturadoV1 {
  orderId: string;
  number: number;
  customerId: string;
  invoiceNumber: string;
  items: {
    sku: string;
    productId: string;
    productName: string;
    size: string;
    material: string;
    quantity: number;
    /** Valor líquido do item (base da comissão). */
    totalCents: Cents;
    artistId: string | null;
    commissionBps: number | null;
  }[];
}

/** v2: cada item leva o formato do produto (N6), para a produção cortar certo. */
export interface PedidoFaturadoV2 extends Omit<PedidoFaturadoV1, "items"> {
  items: (PedidoFaturadoV1["items"][number] & { format: string })[];
}

/**
 * Pedido cancelado (cliente ou equipe): começa a saga de compensação.
 * payment reembolsa o que foi pago e cancela cobranças abertas; production
 * cancela os itens na fila; pricing libera o uso do cupom.
 */
export interface PedidoCanceladoV1 {
  orderId: string;
  number: number;
  customerId: string;
  /** Status de onde saiu (PAGO e FATURADO têm pagamento a devolver). */
  previousStatus: string;
  paid: boolean;
  totalCents: number;
  /** Cupom do pedido: pricing libera o uso (null sem cupom). */
  couponCode: string | null;
  reason: string;
  /** Quem cancelou (cliente ou equipe). */
  actorId: string;
}
