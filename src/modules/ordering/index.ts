import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { makeOrderingHandlers } from "./application/handlers";
import { makeOrdering, type PlaceOrderInput } from "./application/orders";
import { cartAdapter } from "./infra/adapters";
import { typeormOrderRepository } from "./infra/order.repository";

export { orderingSchemas } from "./infra/ordering.schema";
export { OrderConflictError, OrderError } from "./domain/errors";
export {
  PAYMENT_WINDOW_MINUTES,
  UFS,
  formatOrderNumber,
  isPayable,
  type Order,
  type OrderItem,
  type PaymentMethod,
  type ShippingAddress,
  type Uf,
} from "./domain/order";
export {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type OrderStatus,
  type TimelineStep,
} from "./domain/status";
export {
  PEDIDO_CRIADO,
  PEDIDO_PAGO,
  PEDIDO_STATUS_ALTERADO,
  type PedidoCriadoV1,
  type PedidoPagoV1,
  type PedidoStatusAlteradoV1,
} from "./events";
export type { OrderSummary } from "./application/ports";
export type { PlaceOrderInput } from "./application/orders";

const deps = {
  repository: typeormOrderRepository,
  events: outboxEventBus,
};

const ordering = makeOrdering({
  ...deps,
  cart: cartAdapter,
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Checkout: cria o pedido a partir do carrinho (recalculado no servidor). */
export const placeOrder = (input: PlaceOrderInput) => ordering.place(input);

export const listCustomerOrders = (user: CurrentUser) =>
  ordering.listForCustomer(user);

/** Pedido do cliente com linha do tempo; null se for de outro cliente. */
export const getCustomerOrder = (user: CurrentUser, id: string) =>
  ordering.getForCustomer(user, id);

/** Leitura síncrona para o módulo payment (valor, dono e prazo do pedido). */
export const getOrderForPayment = (id: string) => ordering.forPayment(id);

/** Job do worker: expira pedidos sem pagamento depois do prazo. */
export const expireOverdueOrders = () => ordering.expireOverdue();

/** Produtos mais vendidos (pedidos pagos) desde `since`: selo do catálogo. */
export const topSellingProductIds = (since: Date, limit: number) =>
  ordering.topProductIds(since, limit);

/** Handlers da saga de compra (eventos do pagamento), registrados no worker. */
export const orderingHandlers = (): EventHandler[] =>
  makeOrderingHandlers(deps) as EventHandler[];
