import type { EntityManager } from "typeorm";
import type { EventBus } from "@/shared/events";
import type { Cents } from "@/shared/money";
import type { NewOrder, Order, StatusChange } from "../domain/order";
import type { OrderStatus } from "../domain/status";

export interface OrderRepository {
  insert(manager: EntityManager, order: NewOrder): Promise<Order>;
  find(manager: EntityManager, id: string): Promise<Order | null>;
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
  ): Promise<OrderSummary[]>;
  /** Pedidos aguardando pagamento cujo prazo venceu antes de `before`. */
  findExpired(manager: EntityManager, before: Date): Promise<string[]>;
  topProductIds(
    manager: EntityManager,
    since: Date,
    limit: number,
  ): Promise<string[]>;
}

export interface OrderSummary {
  id: string;
  number: number;
  status: OrderStatus;
  totalCents: Cents;
  quantity: number;
  createdAt: Date;
}

/** Carrinho do cliente (API pública do módulo cart), lido no checkout. */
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
