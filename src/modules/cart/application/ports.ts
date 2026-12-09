import type { EntityManager } from "typeorm";
import type { Cents } from "@/shared/money";
import type { CartLine } from "../domain/cart";

export interface StoredCart {
  id: string;
  customerId: string | null;
  lines: CartLine[];
  couponCode: string | null;
  postalCode: string | null;
  shippingService: string | null;
}

export interface CartRepository {
  find(manager: EntityManager, id: string): Promise<StoredCart | null>;
  findByCustomer(
    manager: EntityManager,
    customerId: string,
  ): Promise<StoredCart | null>;
  create(
    manager: EntityManager,
    customerId: string | null,
  ): Promise<StoredCart>;
  /** Grava itens e campos do carrinho (substitui os itens). */
  save(manager: EntityManager, cart: StoredCart): Promise<void>;
  delete(manager: EntityManager, id: string): Promise<void>;
}

/** Leitura do catálogo (API pública do módulo catalog). */
export interface CatalogPort {
  variantsBySku(skus: readonly string[]): Promise<CartVariant[]>;
}

export interface CartVariant {
  sku: string;
  productId: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  /** Formato do produto (N6): com o tamanho, dá as medidas reais. */
  format: string;
  size: string;
  material: string;
  priceCents: Cents;
  available: boolean;
}

/** Preço (API pública do módulo pricing). */
export interface PricingPort {
  quote(input: {
    lines: { unitPriceCents: Cents; quantity: number }[];
    couponCode: string | null;
    customerId: string | null;
    shippingCents?: Cents;
  }): Promise<PricingQuote>;
}

export interface PricingQuote {
  price: {
    quantity: number;
    subtotalCents: Cents;
    quantityDiscount: { percentBps: number; amountCents: Cents } | null;
    couponDiscount: { code: string; amountCents: Cents } | null;
    discountCents: Cents;
    itemsTotalCents: Cents;
    shippingCents: Cents;
    totalCents: Cents;
    /** Desconto rateado por linha (snapshot do pedido). */
    lineDiscountsCents: Cents[];
  };
  coupon:
    | { code: string; applied: true }
    | { code: string; applied: false; reason: string }
    | null;
  nextTier: { minQuantity: number; percentBps: number; missing: number } | null;
}

/** Frete (API pública do módulo shipping). */
export interface ShippingPort {
  quote(input: {
    postalCode: string;
    quantity: number;
    itemsTotalCents: Cents;
  }): Promise<ShippingResult>;
}

export interface ShippingChoice {
  service: string;
  label: string;
  priceCents: Cents;
  carrierPriceCents: Cents;
  deliveryDays: number;
  free: boolean;
}

export type ShippingResult =
  | {
      ok: true;
      postalCode: string;
      options: ShippingChoice[];
      missingForFreeCents: Cents | null;
    }
  | { ok: false; message: string };
