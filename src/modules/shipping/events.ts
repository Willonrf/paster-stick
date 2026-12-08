/** Eventos publicados pelo módulo shipping (contratos versionados). */

export const PEDIDO_ENVIADO = "pedido.enviado";

/** Pacote postado com código de rastreio: o pedido vira ENVIADO. */
export interface PedidoEnviadoV1 {
  orderId: string;
  orderNumber: number;
  customerId: string;
  email: string;
  name: string;
  service: string;
  trackingCode: string;
  trackingUrl: string;
  actorId: string;
}
