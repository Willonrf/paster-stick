import type { EntityManager } from "typeorm";
import type { EventBus, EventHandler } from "@/shared/events";
import { OrderError } from "../domain/errors";
import type { Order } from "../domain/order";
import type { OrderRepository } from "./ports";
import { changeStatus } from "./transitions";

/** Payload dos eventos `pagamento.*` v1 (publicados pelo módulo payment). */
interface PagamentoV1 {
  paymentId: string;
  orderId: string;
  amountCents: number;
}

/** A saga da compra do lado do pedido: reage aos eventos do pagamento. */
export function makeOrderingHandlers(deps: {
  repository: OrderRepository;
  events: EventBus;
  now?: () => Date;
}): EventHandler<PagamentoV1>[] {
  const clock = deps.now ?? (() => new Date());

  async function load(
    manager: EntityManager,
    event: { version: number; type: string; payload: PagamentoV1 },
  ) {
    if (event.version !== 1) {
      throw new Error(`${event.type} v${event.version} não suportado`);
    }
    const order = await deps.repository.find(manager, event.payload.orderId);
    if (!order) throw new Error(`Pedido ${event.payload.orderId} não existe`);
    return order;
  }

  /** CRIADO → AGUARDANDO_PAGAMENTO (cobrança gerada); nos demais, nada muda. */
  const awaitPayment = async (manager: EntityManager, order: Order) =>
    order.status === "CRIADO"
      ? changeStatus(deps, manager, order, "AGUARDANDO_PAGAMENTO", {
          actorId: null,
          at: clock(),
        })
      : order;

  return [
    {
      name: "ordering.cobranca_gerada",
      eventType: "pagamento.criado",
      async handle(event, manager) {
        await awaitPayment(manager, await load(manager, event));
      },
    },
    {
      name: "ordering.pagamento_aprovado",
      eventType: "pagamento.aprovado",
      async handle(event, manager) {
        const order = await load(manager, event);
        const { paymentId } = event.payload;
        if (order.paymentId === paymentId) return; // já aplicado
        // O valor vem do pedido, mas o pago é conferido (defesa em profundidade)
        if (event.payload.amountCents !== order.totalCents) {
          throw new OrderError(
            `Pagamento ${paymentId} de ${event.payload.amountCents} centavos não confere com o total do pedido #${order.number} (${order.totalCents}): reembolse.`,
          );
        }
        if (
          order.status !== "CRIADO" &&
          order.status !== "AGUARDANDO_PAGAMENTO"
        ) {
          // Pago depois de expirar, ou segundo pagamento do mesmo pedido:
          // fica na dead letter para a equipe reembolsar (Sprint 5).
          throw new OrderError(
            `Pagamento ${paymentId} aprovado para o pedido #${order.number} em ${order.status}: reembolse.`,
          );
        }
        const at = clock();
        await changeStatus(
          deps,
          manager,
          await awaitPayment(manager, order),
          "PAGO",
          { actorId: null, at, patch: { paidAt: at, paymentId } },
        );
      },
    },
    {
      // O cliente pode tentar de novo (outro cartão ou Pix) até o prazo
      name: "ordering.pagamento_recusado",
      eventType: "pagamento.recusado",
      async handle(event, manager) {
        await awaitPayment(manager, await load(manager, event));
      },
    },
  ];
}
