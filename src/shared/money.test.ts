import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  allocate,
  formatPercent,
  assertBasisPoints,
  assertCents,
  formatBRL,
  percentOf,
} from "./money";

const amount = fc.integer({ min: 0, max: 100_000_000 });
const bps = fc.integer({ min: 0, max: 10_000 });

describe("assertCents", () => {
  it("aceita inteiros e rejeita frações", () => {
    expect(assertCents(1990)).toBe(1990);
    expect(() => assertCents(19.9)).toThrow(RangeError);
    expect(() => assertCents(Number.NaN)).toThrow(RangeError);
  });
});

describe("assertBasisPoints", () => {
  it("aceita de 0 a 10000", () => {
    expect(assertBasisPoints(0)).toBe(0);
    expect(assertBasisPoints(10_000)).toBe(10_000);
    expect(() => assertBasisPoints(-1)).toThrow(RangeError);
    expect(() => assertBasisPoints(10_001)).toThrow(RangeError);
    expect(() => assertBasisPoints(2.5)).toThrow(RangeError);
  });
});

describe("percentOf", () => {
  it("calcula a comissão padrão de 20%", () => {
    expect(percentOf(1990, 2000)).toBe(398);
  });

  it("arredonda para o centavo mais próximo", () => {
    expect(percentOf(999, 1500)).toBe(150); // 149,85
  });

  it("nunca é negativo nem maior que o valor", () => {
    fc.assert(
      fc.property(amount, bps, (a, p) => {
        const result = percentOf(a, p);
        return Number.isInteger(result) && result >= 0 && result <= a;
      }),
    );
  });
});

describe("allocate", () => {
  it("rateia sem perder centavos", () => {
    expect(allocate(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocate(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(allocate(1000, [3, 0, 1])).toEqual([750, 0, 250]);
  });

  it("rejeita pesos inválidos", () => {
    expect(() => allocate(100, [])).toThrow(RangeError);
    expect(() => allocate(100, [0, 0])).toThrow(RangeError);
    expect(() => allocate(100, [1, -1])).toThrow(RangeError);
    expect(() => allocate(100, [1.5])).toThrow(RangeError);
  });

  it("preserva o total e respeita a proporção", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -10_000_000, max: 10_000_000 }),
        fc.array(fc.integer({ min: 0, max: 100_000 }), { minLength: 1 }),
        (total, weights) => {
          fc.pre(weights.some((w) => w > 0));
          const shares = allocate(total, weights);
          const sum = weights.reduce((a, b) => a + b, 0);
          expect(shares.reduce((a, b) => a + b, 0)).toBe(total);
          shares.forEach((s, i) => {
            const exact = (total * weights[i]) / sum;
            expect(Math.abs(s - exact)).toBeLessThan(1);
          });
        },
      ),
    );
  });
});

describe("formatBRL", () => {
  it("formata em reais", () => {
    expect(formatBRL(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
  });
});

describe("formatPercent", () => {
  it("formata basis points em pt-BR", () => {
    expect(formatPercent(1000)).toBe("10%");
    expect(formatPercent(1250)).toBe("12,5%");
    expect(formatPercent(1)).toBe("0,01%");
  });
});
