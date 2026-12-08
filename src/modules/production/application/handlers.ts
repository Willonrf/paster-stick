import type { EventHandler } from "@/shared/events";
import type { PrintJobRepository } from "./ports";

/** Payload de `pedido.faturado` v1 (publicado pelo módulo ordering). */
interface PedidoFaturadoV1 {
  orderId: string;
  number: number;
  items: {
    sku: string;
    productName: string;
    size: string;
    material: string;
    quantity: number;
  }[];
}

/** O pedido de impressão só nasce do faturamento: um trabalho por item. */
export function makeProductionHandlers(deps: {
  repository: PrintJobRepository;
}): EventHandler<PedidoFaturadoV1>[] {
  return [
    {
      name: "production.criar_impressoes",
      eventType: "pedido.faturado",
      async handle(event, manager) {
        if (event.version !== 1) {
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
            size: item.size,
            material: item.material,
            quantity: item.quantity,
          })),
        );
      },
    },
  ];
}
