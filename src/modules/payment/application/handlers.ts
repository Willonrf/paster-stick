import type { EventHandler } from "@/shared/events";
import { PAGAMENTO_APROVADO } from "../domain/payment";
import type { PagamentoV1 } from "../events";

/**
 * Pedido pago: cancela as outras cobranças pendentes dele (ex.: o Pix gerado
 * antes de pagar com cartão), para o cliente não pagar duas vezes.
 */
export function makePaymentHandlers(deps: {
  cancelOtherPending: (orderId: string, paymentId: string) => Promise<number>;
}): EventHandler<PagamentoV1>[] {
  return [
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
}
