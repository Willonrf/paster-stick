import {
  allocate,
  assertCents,
  percentOf,
  type BasisPoints,
  type Cents,
} from "@/shared/money";
import { couponAmount, type Coupon } from "./coupon";
import { tierFor, type QuantityTier } from "./quantity-discount";

export interface PriceLine {
  unitPriceCents: Cents;
  quantity: number;
}

export interface PriceBreakdown {
  quantity: number;
  subtotalCents: Cents;
  quantityDiscount: { percentBps: BasisPoints; amountCents: Cents } | null;
  couponDiscount: { code: string; amountCents: Cents } | null;
  /** Cupom válido que não entrou por não acumular e o progressivo ser maior. */
  couponOutweighed: boolean;
  discountCents: Cents;
  /** Itens − descontos: base do frete grátis. */
  itemsTotalCents: Cents;
  shippingCents: Cents;
  totalCents: Cents;
  /** Desconto rateado por linha, sem perder centavos (snapshot do pedido). */
  lineDiscountsCents: Cents[];
}

/**
 * Preço do carrinho, calculado só no servidor. Invariantes: total nunca
 * negativo; desconto nunca maior que o subtotal; total = itens − descontos + frete.
 */
export function priceItems(
  lines: readonly PriceLine[],
  options: {
    tiers: readonly QuantityTier[];
    /** Cupom já validado (couponRejection === null), ou null. */
    coupon: Coupon | null;
    shippingCents?: Cents;
  },
): PriceBreakdown {
  const shippingCents = assertCents(options.shippingCents ?? 0);
  if (shippingCents < 0) throw new RangeError("Frete negativo");
  for (const line of lines) {
    assertCents(line.unitPriceCents);
    if (
      line.unitPriceCents < 0 ||
      !Number.isInteger(line.quantity) ||
      line.quantity < 1
    ) {
      throw new RangeError("Linha de preço inválida");
    }
  }
  const lineTotals = lines.map((l) => l.unitPriceCents * l.quantity);
  const subtotalCents = lineTotals.reduce((a, b) => a + b, 0);
  const quantity = lines.reduce((a, l) => a + l.quantity, 0);

  const tier = tierFor(quantity, options.tiers);
  let quantityDiscount = tier
    ? {
        percentBps: tier.percentBps,
        amountCents: percentOf(subtotalCents, tier.percentBps),
      }
    : null;
  let couponDiscount: PriceBreakdown["couponDiscount"] = null;
  let couponOutweighed = false;

  const coupon = options.coupon;
  if (coupon) {
    if (coupon.combinable) {
      const base = subtotalCents - (quantityDiscount?.amountCents ?? 0);
      couponDiscount = {
        code: coupon.code,
        amountCents: couponAmount(coupon, base),
      };
    } else {
      // Não acumula: vale o que der mais desconto ao cliente
      const alone = couponAmount(coupon, subtotalCents);
      if (alone >= (quantityDiscount?.amountCents ?? 0)) {
        couponDiscount = { code: coupon.code, amountCents: alone };
        quantityDiscount = null;
      } else {
        couponOutweighed = true;
      }
    }
  }

  const discountCents = Math.min(
    subtotalCents,
    (quantityDiscount?.amountCents ?? 0) + (couponDiscount?.amountCents ?? 0),
  );
  const itemsTotalCents = subtotalCents - discountCents;
  return {
    quantity,
    subtotalCents,
    quantityDiscount,
    couponDiscount,
    couponOutweighed,
    discountCents,
    itemsTotalCents,
    shippingCents,
    totalCents: itemsTotalCents + shippingCents,
    lineDiscountsCents:
      subtotalCents > 0
        ? allocate(discountCents, lineTotals)
        : lineTotals.map(() => 0),
  };
}
