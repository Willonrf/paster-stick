import type { CartView } from "@/modules/cart";
import { describeVariant } from "@/modules/catalog";

export interface MiniCartItem {
  sku: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  /** "6 × 8 cm · Vinil fosco" */
  label: string;
  quantity: number;
  lineTotalCents: number;
}

/** Resumo do carrinho para o painel lateral: só dados prontos para exibir. */
export interface MiniCart {
  items: MiniCartItem[];
  /** Itens que saíram da loja (fora do total). */
  unavailable: number;
  quantity: number;
  subtotalCents: number;
  discountCents: number;
  itemsTotalCents: number;
  nextTier: { percentBps: number; missing: number } | null;
  /** Quanto falta para o frete grátis; 0 = já tem; null = loja sem frete grátis. */
  missingForFreeCents: number | null;
}

export function toMiniCart(
  cart: CartView,
  freeShippingMinCents: number | null,
): MiniCart {
  const { price, nextTier } = cart.pricing;
  return {
    items: cart.items.map((item) => ({
      sku: item.sku,
      name: item.name,
      slug: item.slug,
      imageUrl: item.imageUrl,
      label: describeVariant(item),
      quantity: item.quantity,
      lineTotalCents: item.lineTotalCents,
    })),
    unavailable: cart.unavailable.length,
    quantity: price.quantity,
    subtotalCents: price.subtotalCents,
    discountCents: price.discountCents,
    itemsTotalCents: price.itemsTotalCents,
    nextTier: nextTier
      ? { percentBps: nextTier.percentBps, missing: nextTier.missing }
      : null,
    missingForFreeCents:
      freeShippingMinCents === null
        ? null
        : Math.max(0, freeShippingMinCents - price.itemsTotalCents),
  };
}
