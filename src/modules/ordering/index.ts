import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { recordAuditLog } from "@/modules/audit";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { makeAddressBook, type AddressInput } from "./application/address-book";
import { makeOrderAdmin } from "./application/admin";
import { makeOrderingHandlers } from "./application/handlers";
import { makeOrdering, type PlaceOrderInput } from "./application/orders";
import type { AdminOrderFilters } from "./domain/admin-filters";
import { makeCancellation } from "./application/cancellation";
import { artistsAdapter, cartAdapter, printingAdapter } from "./infra/adapters";
import { manualInvoiceIssuer } from "./infra/manual-invoice-issuer";
import { sqlSavedAddressRepository } from "./infra/saved-address.repository";
import {
  documentContext,
  typeormOrderRepository,
} from "./infra/order.repository";
import { fieldCipherFromEnv } from "@/shared/crypto";
import { reencryptColumn } from "@/shared/crypto-rotation";

export { orderingSchemas } from "./infra/ordering.schema";
export { OrderConflictError, OrderError } from "./domain/errors";
export {
  PAYMENT_WINDOW_MINUTES,
  UFS,
  formatOrderNumber,
  isPayable,
  type Order,
  type OrderItem,
  type BuyerContact,
  type PaymentMethod,
  type ShippingAddress,
  type Uf,
} from "./domain/order";
export {
  CANCELLABLE,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  type OrderStatus,
  type TimelineStep,
} from "./domain/status";
export {
  ADMIN_PAGE_SIZE,
  adminOrderSearchParams,
  parseAdminOrderFilters,
  type AdminOrderFilters,
} from "./domain/admin-filters";
export { formatAccessKey, type Invoice } from "./domain/invoice";
export {
  MAX_SAVED_ADDRESSES,
  formatAddressLine,
  type SavedAddress,
} from "./domain/saved-address";
export type { AddressInput } from "./application/address-book";
export {
  PEDIDO_CANCELADO,
  PEDIDO_CRIADO,
  PEDIDO_FATURADO,
  PEDIDO_PAGO,
  PEDIDO_STATUS_ALTERADO,
  type PedidoCanceladoV1,
  type PedidoCriadoV1,
  type PedidoFaturadoV1,
  type PedidoFaturadoV2,
  type PedidoPagoV1,
  type PedidoStatusAlteradoV1,
} from "./events";
export type {
  AdminOrderPage,
  AdminOrderRow,
  CustomerOrderSummary,
  OrderSummary,
} from "./application/ports";
export type { PlaceOrderInput } from "./application/orders";

const deps = {
  repository: typeormOrderRepository,
  events: outboxEventBus,
};

const ordering = makeOrdering({
  ...deps,
  cart: cartAdapter,
  artists: artistsAdapter,
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Checkout: cria o pedido a partir do carrinho (recalculado no servidor). */
export const placeOrder = (input: PlaceOrderInput) => ordering.place(input);

/** CPF e telefone do último pedido do cliente (preenche o checkout). */
export const getLastBuyerContact = (user: CurrentUser) =>
  ordering.lastBuyer(user);

// ---------- Endereços guardados (/conta/enderecos, L2) ----------

const addressBook = makeAddressBook({
  repository: sqlSavedAddressRepository,
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Endereços da conta, o padrão primeiro. */
export const listSavedAddresses = (user: CurrentUser) => addressBook.list(user);

/** Guarda um endereço novo (até 5); o primeiro vira o padrão. */
export const addSavedAddress = (user: CurrentUser, input: AddressInput) =>
  addressBook.add(user, input);

export const updateSavedAddress = (
  user: CurrentUser,
  id: string,
  input: AddressInput,
) => addressBook.update(user, id, input);

/** Apaga; se era o padrão, o mais novo assume. */
export const removeSavedAddress = (user: CurrentUser, id: string) =>
  addressBook.remove(user, id);

export const makeSavedAddressDefault = (user: CurrentUser, id: string) =>
  addressBook.makeDefault(user, id);

export const listCustomerOrders = (user: CurrentUser) =>
  ordering.listForCustomer(user);

/** Pedido do cliente com linha do tempo; null se for de outro cliente. */
export const getCustomerOrder = (user: CurrentUser, id: string) =>
  ordering.getForCustomer(user, id);

const admin = makeOrderAdmin({
  ...deps,
  invoiceIssuer: manualInvoiceIssuer,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

const cancellation = makeCancellation({
  ...deps,
  printing: printingAdapter,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** O cliente cancela o próprio pedido até a impressão começar (N10). */
export const cancelOrderByCustomer = (
  user: CurrentUser,
  input: { orderId: string; version: number },
) => cancellation.byCustomer(user, input);

/** A equipe cancela com motivo, até a impressão começar; auditado. */
export const cancelOrderByStaff = (
  actor: CurrentUser,
  input: { orderId: string; version: number; reason: string },
) => cancellation.byStaff(actor, input);

// ---------- /adm/pedidos (equipe) ----------

/** Vendas, pedidos, adesivos e ticket médio desde `since`. Só ADMIN. */
export const getSalesSummary = (actor: CurrentUser, since: Date) =>
  admin.sales(actor, since);

/** O cliente tem pedido em andamento? (exclusão da conta, LGPD) */
export const hasOpenOrders = async (customerId: string) =>
  deps.repository.hasOpenOrders((await getDataSource()).manager, customerId);

/** Pedidos em cada status agora (painel do /adm). */
export const countOrdersByStatus = (actor: CurrentUser) =>
  admin.statusCounts(actor);

/** Lista paginada com filtros e contagem por status (ADMIN ou OPERADOR_PRODUCAO). */
export const listOrdersForAdmin = (
  actor: CurrentUser,
  filters: AdminOrderFilters,
) => admin.list(actor, filters);

/** Pedido com histórico completo para a equipe; null se não existe. */
export const getOrderForAdmin = (actor: CurrentUser, id: string) =>
  admin.get(actor, id);

/** ENVIADO → ENTREGUE pela equipe, com auditoria. */
export const markOrderDelivered = (
  actor: CurrentUser,
  input: { orderId: string; version: number },
) => admin.markDelivered(actor, input);

/** Leitura síncrona para o módulo shipping (endereço, itens, nota, status). */
export const getOrderForShipping = (id: string) => ordering.forPayment(id);

/** Registra a NF-e (adapter manual) e leva o pedido a FATURADO. Só ADMIN. */
export const registerInvoice = (
  actor: CurrentUser,
  input: { orderId: string; version: number; number: string; key: string },
) => admin.registerInvoice(actor, input);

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

/**
 * Troca da DATA_ENCRYPTION_KEY: recifra o CPF/CNPJ do comprador nos pedidos
 * com a chave atual (npm run crypto:reencrypt; roteiro em docs/operacao.md).
 */
export const reencryptBuyerDocuments = async (options: { dryRun: boolean }) => [
  await reencryptColumn(
    await getDataSource(),
    fieldCipherFromEnv(),
    {
      table: "orders",
      column: "buyer_document_enc",
      context: documentContext,
    },
    options,
  ),
];
