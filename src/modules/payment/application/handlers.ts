import type { EventHandler } from "@/shared/events";
import { PAGAMENTO_APROVADO } from "../domain/payment";
import type { PagamentoV1 } from "../events";

/** Payload de `pedido.cancelado` v1 (publicado pelo módulo ordering). */
interface PedidoCanceladoV1 {
  orderId: string;
}

/**
 * Pedido pago: cancela as outras cobranças pendentes dele (ex.: o Pix gerado
 * antes de pagar com cartão), para o cliente não pagar duas vezes.
 */
export function makePaymentHandlers(deps: {
  cancelOtherPending: (orderId: string, paymentId: string) => Promise<number>;
  compensateCanceledOrder: (orderId: string) => Promise<unknown>;
}): EventHandler<PagamentoV1 | PedidoCanceladoV1>[] {
  const cancelHandler: EventHandler<PedidoCanceladoV1> = {
    // Saga de compensação: reembolsa o que foi pago, cancela o que está aberto
    name: "payment.compensar_cancelamento",
    eventType: "pedido.cancelado",
    async handle(event) {
      if (event.version !== 1) {
        throw new Error(`${event.type} v${event.version} não suportado`);
      }
      await deps.compensateCanceledOrder(event.payload.orderId);
    },
  };
  const handlers: EventHandler<PagamentoV1>[] = [
    {
      name: "payment.cancelar_pendentes",
      eventType: PAGAMENTO_APROVADO,
      async handle(event) {
        if (event.version !== 1) {
          throw new Error(`${event.type} v${event.version} não suportado`);
        }
        await deps.cancelOtherPending(
          event.payload.orderId,
          event.payload.paymentId,
        );
      },
    },
  ];
  return [...handlers, cancelHandler] as EventHandler<
    PagamentoV1 | PedidoCanceladoV1
  >[];
}
