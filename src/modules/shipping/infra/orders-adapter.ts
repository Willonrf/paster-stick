import { getOrderForShipping } from "@/modules/ordering";
import type { OrdersPort } from "../application/ports";

/** Pedido pela API pública do ordering (embrulhada: os módulos se carregam em ciclo). */
export const orderingOrders: OrdersPort = {
  async find(orderId) {
    const order = await getOrderForShipping(orderId);
    if (!order) return null;
    return {
      id: order.id,
      number: order.number,
      status: order.status,
      customerId: order.customerId,
      customerEmail: order.customerEmail,
      customerName: order.customerName,
      shippingService: order.shippingService,
      address: order.address,
      items: order.items.map((i) => ({
        productName: i.productName,
        quantity: i.quantity,
        totalCents: i.totalCents,
      })),
      invoice: order.invoice ? { key: order.invoice.key } : null,
    };
  },
};
