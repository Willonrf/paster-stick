import type { EventHandler } from "@/shared/events";
import type { PrintJobRepository } from "./ports";

/**
 * Payload de `pedido.faturado` (publicado pelo módulo ordering). A v2 traz o
 * formato do item; na v1 (pedidos anteriores ao formato) tudo era quadrado.
 */
interface PedidoFaturado {
  orderId: string;
  number: number;
  items: {
    sku: string;
    productName: string;
    format?: string;
    size: string;
    material: string;
    quantity: number;
  }[];
}

/** Payload de `pedido.cancelado` v1 (publicado pelo módulo ordering). */
interface PedidoCanceladoV1 {
  orderId: string;
  reason: string;
  actorId: string;
}

/** O pedido de impressão só nasce do faturamento: um trabalho por item. */
export function makeProductionHandlers(deps: {
  repository: PrintJobRepository;
  now?: () => Date;
}): EventHandler<PedidoFaturado | PedidoCanceladoV1>[] {
  const clock = deps.now ?? (() => new Date());
  const canceled: EventHandler<PedidoCanceladoV1> = {
    // Saga de compensação: os itens ainda não impressos saem do quadro
    name: "production.cancelar_impressoes",
    eventType: "pedido.cancelado",
    async handle(event, manager) {
      if (event.version !== 1) {
        throw new Error(`${event.type} v${event.version} não suportado`);
      }
      const at = clock();
      const jobs = await deps.repository.cancelOrder(
        manager,
        event.payload.orderId,
        at,
      );
      for (const job of jobs) {
        await deps.repository.appendHistory(manager, job.id, [
          {
            from: job.stage,
            to: "CANCELADO",
            actorId: event.payload.actorId,
            reason: event.payload.reason,
            at,
          },
        ]);
      }
    },
  };
  const created: EventHandler<PedidoFaturado>[] = [
    {
      name: "production.criar_impressoes",
      eventType: "pedido.faturado",
      async handle(event, manager) {
        if (event.version !== 1 && event.version !== 2) {
          throw new Error(`${event.type} v${event.version} não suportado`);
        }
        const { orderId, number, items } = event.payload;
        await deps.repository.insertMany(
          manager,
          items.map((item, position) => ({
            orderId,
            orderNumber: number,
            position,
            sku: item.sku,
            productName: item.productName,
            format: item.format ?? "QUADRADO",
            size: item.size,
            material: item.material,
            quantity: item.quantity,
          })),
        );
      },
    },
  ];
  return [...created, canceled] as EventHandler<
    PedidoFaturado | PedidoCanceladoV1
  >[];
}
