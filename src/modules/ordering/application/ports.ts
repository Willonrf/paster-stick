import type { EntityManager } from "typeorm";
import type { EventBus } from "@/shared/events";
import type { Cents } from "@/shared/money";
import type { AdminOrderFilters } from "../domain/admin-filters";
import type { Invoice } from "../domain/invoice";
import type {
  NewOrder,
  Order,
  PaymentMethod,
  StatusChange,
} from "../domain/order";
import type { OrderStatus } from "../domain/status";

export interface OrderRepository {
  /**
   * Grava o pedido novo; null se o cliente já usou essa chave de checkout
   * (reenvio). Um reenvio concorrente espera o primeiro terminar.
   */
  insert(
    manager: EntityManager,
    order: NewOrder,
    checkoutKey: string,
  ): Promise<Order | null>;
  find(manager: EntityManager, id: string): Promise<Order | null>;
  findByCheckoutKey(
    manager: EntityManager,
    customerId: string,
    checkoutKey: string,
  ): Promise<Order | null>;
  /**
   * Grava status e campos mutáveis se `version` ainda for a lida
   * (concorrência otimista). false = outra ação alterou o pedido antes.
   */
  update(manager: EntityManager, order: Order): Promise<boolean>;
  appendHistory(
    manager: EntityManager,
    orderId: string,
    change: StatusChange,
  ): Promise<void>;
  history(manager: EntityManager, orderId: string): Promise<StatusChange[]>;
  listByCustomer(
    manager: EntityManager,
    customerId: string,
  ): Promise<CustomerOrderSummary[]>;
  /** Busca do /adm/pedidos, paginada, com a contagem por status. */
  listForAdmin(
    manager: EntityManager,
    filters: AdminOrderFilters,
    pageSize: number,
  ): Promise<AdminOrderPage>;
  invoiceKeyInUse(manager: EntityManager, key: string): Promise<boolean>;
  /** Pedidos aguardando pagamento cujo prazo venceu antes de `before`. */
  findExpired(manager: EntityManager, before: Date): Promise<string[]>;
  topProductIds(
    manager: EntityManager,
    since: Date,
    limit: number,
  ): Promise<string[]>;
  /** Pedidos vendidos (pagos e não cancelados) desde `since`. */
  salesSince(
    manager: EntityManager,
    since: Date,
  ): Promise<{ revenueCents: number; orders: number; items: number }>;
  /** O cliente tem pedido que ainda não terminou (entregue, cancelado…)? */
  hasOpenOrders(manager: EntityManager, customerId: string): Promise<boolean>;
  /** Contato do comprador no último pedido do cliente (preenche o checkout). */
  lastBuyer(
    manager: EntityManager,
    customerId: string,
  ): Promise<Order["buyer"]>;
  /** Conta excluída: troca o e-mail e apaga CPF e telefone dos pedidos. */
  anonymizeCustomer(
    manager: EntityManager,
    customerId: string,
    email: string,
  ): Promise<void>;
  /** Quantos pedidos há em cada status agora. */
  countByStatus(
    manager: EntityManager,
  ): Promise<Partial<Record<OrderStatus, number>>>;
}

export interface OrderSummary {
  id: string;
  number: number;
  status: OrderStatus;
  totalCents: Cents;
  quantity: number;
  createdAt: Date;
}

/** Lista do cliente: também quando foi entregue (prazo do arrependimento). */
export interface CustomerOrderSummary extends OrderSummary {
  deliveredAt: Date | null;
}

export interface AdminOrderRow extends OrderSummary {
  customerName: string;
  customerEmail: string;
  paymentMethod: PaymentMethod;
}

export interface AdminOrderPage {
  rows: AdminOrderRow[];
  /** Total que atende aos filtros (para a paginação). */
  total: number;
  /** Pedidos por status, sem o filtro de status (os atalhos da lista). */
  byStatus: Partial<Record<OrderStatus, number>>;
}

/**
 * Emissão da NF-e (porta externa). No MVP o adapter é manual: a nota é emitida
 * fora do sistema e a equipe registra número e chave, que o adapter confere.
 */
export interface InvoiceIssuer {
  issue(
    order: Order,
    manual: { number: string; key: string },
    at: Date,
  ): Promise<Invoice>;
}

export type RecordAuditLog = (
  manager: EntityManager,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  },
) => Promise<void>;

/** Produção (API pública do módulo production): o cancelamento confere a impressão. */
export interface PrintingPort {
  /** Algum item do pedido já saiu da fila (ou falhou e voltou)? */
  hasStarted(orderId: string): Promise<boolean>;
}

/** Carrinho do cliente (API pública do módulo cart), lido no checkout. */
/**
 * Artista e comissão (N2) de cada produto vendido, gravados no item do pedido
 * (snapshot). Produtos da casa ficam fora do mapa.
 */
export interface ArtistsPort {
  ofProducts(
    productIds: readonly string[],
  ): Promise<Map<string, { artistId: string; commissionBps: number }>>;
}

export interface CartPort {
  view(owner: CartOwner): Promise<CheckoutCart>;
  clear(owner: CartOwner): Promise<void>;
}

export interface CartOwner {
  cartId: string | null;
  customerId: string | null;
}

export interface CheckoutCart {
  items: {
    sku: string;
    productId: string;
    name: string;
    format: string;
    size: string;
    material: string;
    priceCents: Cents;
    quantity: number;
  }[];
  unavailable: { sku: string }[];
  pricing: {
    price: {
      subtotalCents: Cents;
      discountCents: Cents;
      shippingCents: Cents;
      totalCents: Cents;
      couponDiscount: { code: string } | null;
      lineDiscountsCents: Cents[];
    };
  };
  shipping:
    | {
        postalCode: string;
        selected: { service: string; deliveryDays: number };
      }
    | { postalCode: string; error: string }
    | null;
}

export interface OrderingDeps {
  repository: OrderRepository;
  events: EventBus;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  read: () => Promise<EntityManager>;
  now?: () => Date;
}
