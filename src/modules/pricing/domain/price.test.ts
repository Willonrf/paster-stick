import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Coupon } from "./coupon";
import { priceItems, type PriceLine } from "./price";
import type { QuantityTier } from "./quantity-discount";

const tiers: QuantityTier[] = [
  { minQuantity: 10, percentBps: 1000 },
  { minQuantity: 20, percentBps: 1500 },
];

const coupon = (over: Partial<Coupon> = {}): Coupon => ({
  id: "c1",
  code: "ARTE10",
  kind: "PERCENTUAL",
  value: 1000,
  startsAt: null,
  endsAt: null,
  maxUses: null,
  maxUsesPerCustomer: null,
  minSubtotalCents: null,
  combinable: true,
  active: true,
  ...over,
});

const line = (unitPriceCents: number, quantity: number): PriceLine => ({
  unitPriceCents,
  quantity,
});

describe("preço do carrinho", () => {
  it("sem desconto: total = subtotal + frete", () => {
    const price = priceItems([line(790, 2), line(1490, 1)], {
      tiers,
      coupon: null,
      shippingCents: 1500,
    });
    expect(price).toMatchObject({
      quantity: 3,
      subtotalCents: 3070,
      quantityDiscount: null,
      couponDiscount: null,
      discountCents: 0,
      itemsTotalCents: 3070,
      totalCents: 4570,
    });
  });

  it("aplica a faixa atingida do desconto progressivo", () => {
    const at10 = priceItems([line(1000, 10)], { tiers, coupon: null });
    expect(at10.quantityDiscount).toEqual({
      percentBps: 1000,
      amountCents: 1000,
    });
    const at25 = priceItems([line(1000, 25)], { tiers, coupon: null });
    expect(at25.quantityDiscount).toEqual({
      percentBps: 1500,
      amountCents: 3750,
    });
    expect(at25.totalCents).toBe(21250);
  });

  it("cupom que acumula incide sobre o valor já com o progressivo", () => {
    const price = priceItems([line(1000, 10)], { tiers, coupon: coupon() });
    // 10.000 − 10% = 9.000; cupom 10% sobre 9.000 = 900
    expect(price.couponDiscount).toEqual({ code: "ARTE10", amountCents: 900 });
    expect(price.discountCents).toBe(1900);
    expect(price.totalCents).toBe(8100);
  });

  it("cupom que não acumula: vale o maior desconto", () => {
    const bigCoupon = coupon({ combinable: false, value: 2000 });
    const withCoupon = priceItems([line(1000, 10)], {
      tiers,
      coupon: bigCoupon,
    });
    expect(withCoupon.quantityDiscount).toBeNull();
    expect(withCoupon.couponDiscount?.amountCents).toBe(2000);

    const smallCoupon = coupon({ combinable: false, kind: "FIXO", value: 500 });
    const withTier = priceItems([line(1000, 10)], {
      tiers,
      coupon: smallCoupon,
    });
    expect(withTier.couponDiscount).toBeNull();
    expect(withTier.couponOutweighed).toBe(true);
    expect(withTier.quantityDiscount?.amountCents).toBe(1000);
  });

  it("cupom fixo nunca passa do valor dos itens", () => {
    const price = priceItems([line(500, 1)], {
      tiers,
      coupon: coupon({ kind: "FIXO", value: 5000 }),
      shippingCents: 1200,
    });
    expect(price.discountCents).toBe(500);
    expect(price.itemsTotalCents).toBe(0);
    expect(price.totalCents).toBe(1200);
  });

  it("recusa linha ou frete inválidos", () => {
    expect(() => priceItems([line(100, 0)], { tiers, coupon: null })).toThrow();
    expect(() => priceItems([line(-1, 1)], { tiers, coupon: null })).toThrow();
    expect(() => priceItems([line(1.5, 1)], { tiers, coupon: null })).toThrow();
    expect(() =>
      priceItems([line(100, 1)], { tiers, coupon: null, shippingCents: -1 }),
    ).toThrow();
  });

  it("carrinho vazio custa só o frete", () => {
    expect(priceItems([], { tiers, coupon: coupon() })).toMatchObject({
      subtotalCents: 0,
      discountCents: 0,
      totalCents: 0,
      lineDiscountsCents: [],
    });
  });
});

describe("invariantes de dinheiro (propriedades)", () => {
  const lines = fc.array(
    fc.record({
      unitPriceCents: fc.integer({ min: 0, max: 100_000 }),
      quantity: fc.integer({ min: 1, max: 200 }),
    }),
    { maxLength: 30 },
  );
  const tierList = fc.uniqueArray(
    fc.record({
      minQuantity: fc.integer({ min: 2, max: 500 }),
      percentBps: fc.integer({ min: 1, max: 9000 }),
    }),
    { selector: (t) => t.minQuantity, maxLength: 5 },
  );
  const maybeCoupon = fc.option(
    fc.record({
      kind: fc.constantFrom("PERCENTUAL" as const, "FIXO" as const),
      value: fc.integer({ min: 1, max: 10_000 }),
      combinable: fc.boolean(),
    }),
    { nil: null },
  );

  it("total ≥ 0, desconto ≤ subtotal, total = itens − descontos + frete, rateio exato", () => {
    fc.assert(
      fc.property(
        lines,
        tierList,
        maybeCoupon,
        fc.integer({ min: 0, max: 50_000 }),
        (items, tiersList, c, shippingCents) => {
          const price = priceItems(items, {
            tiers: tiersList,
            coupon: c ? coupon(c) : null,
            shippingCents,
          });
          const subtotal = items.reduce(
            (s, l) => s + l.unitPriceCents * l.quantity,
            0,
          );
          expect(price.subtotalCents).toBe(subtotal);
          expect(price.totalCents).toBeGreaterThanOrEqual(0);
          expect(price.discountCents).toBeGreaterThanOrEqual(0);
          expect(price.discountCents).toBeLessThanOrEqual(subtotal);
          expect(price.totalCents).toBe(
            subtotal - price.discountCents + shippingCents,
          );
          expect(price.discountCents).toBe(
            (price.quantityDiscount?.amountCents ?? 0) +
              (price.couponDiscount?.amountCents ?? 0),
          );
          // Cupom que não acumula nunca convive com o progressivo
          if (c && !c.combinable) {
            expect(price.quantityDiscount && price.couponDiscount).toBeFalsy();
          }
          // O rateio por linha soma o desconto e nenhuma linha fica negativa
          expect(price.lineDiscountsCents.reduce((a, b) => a + b, 0)).toBe(
            price.discountCents,
          );
          price.lineDiscountsCents.forEach((d, i) => {
            expect(d).toBeGreaterThanOrEqual(0);
            expect(d).toBeLessThanOrEqual(
              items[i].unitPriceCents * items[i].quantity,
            );
          });
        },
      ),
    );
  });

  it("mais adesivos nunca diminuem o desconto progressivo", () => {
    fc.assert(
      fc.property(
        tierList,
        fc.integer({ min: 1, max: 600 }),
        fc.integer({ min: 1, max: 100 }),
        (tiersList, quantity, extra) => {
          const sorted = [...tiersList].sort(
            (a, b) => a.minQuantity - b.minQuantity,
          );
          // faixas coerentes: mais quantidade, desconto maior ou igual
          const coherent = sorted.map((t, i) => ({
            ...t,
            percentBps: Math.max(
              ...sorted.slice(0, i + 1).map((x) => x.percentBps),
            ),
          }));
          const bps = (q: number) =>
            priceItems([line(1000, q)], { tiers: coherent, coupon: null })
              .quantityDiscount?.percentBps ?? 0;
          expect(bps(quantity + extra)).toBeGreaterThanOrEqual(bps(quantity));
        },
      ),
    );
  });
});
