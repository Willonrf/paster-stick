import { describe, expect, it } from "vitest";
import type { CartView } from "@/modules/cart";
import { toMiniCart } from "./mini-cart";

const cart = {
  id: "c1",
  items: [
    {
      sku: "PS-GATO-8x8-HO",
      productId: "p1",
      slug: "gato",
      name: "Gato",
      imageUrl: null,
      format: "QUADRADO",
      size: "8x8",
      material: "HOLOGRAFICO",
      priceCents: 1000,
      available: true,
      quantity: 3,
      lineTotalCents: 3000,
    },
  ],
  unavailable: [],
  quantity: 3,
  pricing: {
    price: {
      quantity: 3,
      subtotalCents: 3000,
      quantityDiscount: null,
      couponDiscount: null,
      discountCents: 0,
      itemsTotalCents: 3000,
      shippingCents: 0,
      totalCents: 3000,
      lineDiscountsCents: [0],
    },
    coupon: null,
    nextTier: { minQuantity: 10, percentBps: 1000, missing: 7 },
  },
  shipping: null,
} as unknown as CartView;

describe("toMiniCart", () => {
  it("descreve a variante e mostra quanto falta para desconto e frete grátis", () => {
    expect(toMiniCart(cart, 5000)).toMatchObject({
      items: [{ label: "8 × 8 cm · Holográfico", quantity: 3 }],
      itemsTotalCents: 3000,
      nextTier: { percentBps: 1000, missing: 7 },
      missingForFreeCents: 2000,
    });
  });

  it("frete grátis já atingido vira 0; sem frete grátis, null", () => {
    expect(toMiniCart(cart, 2000).missingForFreeCents).toBe(0);
    expect(toMiniCart(cart, null).missingForFreeCents).toBeNull();
  });
});
