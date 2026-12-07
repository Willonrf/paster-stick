import { describe, expect, it } from "vitest";
import { assertTier, nextTier, tierFor } from "./quantity-discount";

const tiers = [
  { minQuantity: 20, percentBps: 1500 },
  { minQuantity: 10, percentBps: 1000 },
];

describe("desconto progressivo", () => {
  it("escolhe a maior faixa atingida", () => {
    expect(tierFor(9, tiers)).toBeNull();
    expect(tierFor(10, tiers)?.percentBps).toBe(1000);
    expect(tierFor(35, tiers)?.percentBps).toBe(1500);
  });

  it("mostra quanto falta para a próxima faixa", () => {
    expect(nextTier(7, tiers)).toEqual({
      minQuantity: 10,
      percentBps: 1000,
      missing: 3,
    });
    expect(nextTier(12, tiers)?.missing).toBe(8);
    expect(nextTier(20, tiers)).toBeNull();
  });

  it("valida a faixa", () => {
    expect(() => assertTier({ minQuantity: 1, percentBps: 1000 })).toThrow(
      "pelo menos 2",
    );
    expect(() => assertTier({ minQuantity: 10_001, percentBps: 100 })).toThrow(
      "no máximo 10.000",
    );
    expect(() => assertTier({ minQuantity: 5, percentBps: 9001 })).toThrow(
      "entre 0,01% e 90%",
    );
    expect(() => assertTier({ minQuantity: 5, percentBps: 500 })).not.toThrow();
  });
});
