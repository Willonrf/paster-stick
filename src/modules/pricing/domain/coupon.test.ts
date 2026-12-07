import { describe, expect, it } from "vitest";
import {
  assertCouponInput,
  couponAmount,
  couponRejection,
  normalizeCouponCode,
  type Coupon,
  type CouponInput,
} from "./coupon";

const now = new Date("2026-12-06T12:00:00Z");
const input = (over: Partial<CouponInput> = {}): CouponInput => ({
  code: "ARTE10",
  kind: "PERCENTUAL",
  value: 1000,
  startsAt: null,
  endsAt: null,
  maxUses: null,
  maxUsesPerCustomer: null,
  minSubtotalCents: null,
  combinable: false,
  ...over,
});
const coupon = (over: Partial<Coupon> = {}): Coupon => ({
  id: "c1",
  active: true,
  ...input(),
  ...over,
});
const usage = { total: 0, byCustomer: 0 };

describe("cupom", () => {
  it("normaliza o código digitado", () => {
    expect(normalizeCouponCode("  arte 10 ")).toBe("ARTE10");
  });

  it.each([
    [{ code: "a" }, "3 a 30 caracteres"],
    [{ code: "COM ESPAÇO" }, "3 a 30 caracteres"],
    [{ value: 0 }, "entre 0,01% e 100%"],
    [{ value: 10_001 }, "Percentual em basis points inválido"],
    [{ kind: "FIXO" as const, value: 0 }, "maior que zero"],
    [{ maxUses: 0 }, "limite total"],
    [{ maxUsesPerCustomer: 1.5 }, "por cliente"],
    [
      { startsAt: now, endsAt: new Date("2026-12-01T00:00:00Z") },
      "depois do início",
    ],
  ])("recusa %o", (over, message) => {
    expect(() => assertCouponInput(input(over))).toThrow(message);
  });

  it("aceita um cupom válido", () => {
    expect(() => assertCouponInput(input())).not.toThrow();
    expect(() =>
      assertCouponInput(
        input({ kind: "FIXO", value: 500, minSubtotalCents: 3000 }),
      ),
    ).not.toThrow();
  });

  it("explica por que o cupom não vale", () => {
    const check = (over: Partial<Coupon>, ctx = {}) =>
      couponRejection(coupon(over), {
        now,
        subtotalCents: 5000,
        usage,
        ...ctx,
      });
    expect(check({})).toBeNull();
    expect(check({ active: false })).toContain("não está mais ativo");
    expect(check({ startsAt: new Date("2026-12-07T00:00:00Z") })).toContain(
      "ainda não começou",
    );
    expect(check({ endsAt: now })).toContain("expirou");
    expect(
      check({ maxUses: 3 }, { usage: { total: 3, byCustomer: 0 } }),
    ).toContain("limite de usos");
    expect(
      check({ maxUsesPerCustomer: 1 }, { usage: { total: 1, byCustomer: 1 } }),
    ).toContain("máximo de vezes");
    // sem conta, o limite por cliente fica para o checkout
    expect(
      check(
        { maxUsesPerCustomer: 1 },
        { usage: { total: 1, byCustomer: null } },
      ),
    ).toBeNull();
    expect(check({ minSubtotalCents: 6000 })).toContain("valor mínimo");
  });

  it("calcula o desconto sem passar da base", () => {
    expect(couponAmount(coupon(), 1995)).toBe(200);
    expect(couponAmount(coupon({ kind: "FIXO", value: 700 }), 500)).toBe(500);
    expect(couponAmount(coupon(), 0)).toBe(0);
  });
});
