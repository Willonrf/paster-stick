import { getUserRegisteredAt } from "@/modules/identity";
import { getOrderForPayment } from "@/modules/ordering";
import type { OrderPort } from "../application/ports";

// Embrulhadas: os módulos se carregam em ciclo pelo registro de entidades
export const ordersAdapter: OrderPort = {
  async find(orderId) {
    const order = await getOrderForPayment(orderId);
    if (!order) return null;
    return {
      ...order,
      customerRegisteredAt: await getUserRegisteredAt(order.customerId),
    };
  },
};
