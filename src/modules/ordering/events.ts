/** Eventos publicados pelo módulo ordering (contratos versionados). */
import type { Cents } from "@/shared/money";
import type { PaymentMethod } from "./domain/order";
import type { OrderStatus } from "./domain/status";

export const PEDIDO_CRIADO = "pedido.criado";
export const PEDIDO_STATUS_ALTERADO = "pedido.status_alterado";
export const PEDIDO_PAGO = "pedido.pago";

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
