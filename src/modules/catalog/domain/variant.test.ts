import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MATERIALS,
  SIZES,
  priceFrom,
  skuFor,
  sortVariants,
  type Variant,
} from "./variant";

const variant = (over: Partial<Variant>): Variant => ({
  size: "5x5",
  material: "VINIL_FOSCO",
  sku: "",
  priceCents: 100,
  active: true,
  ...over,
});

describe("variantes", () => {
  it("o preço 'a partir de' considera só as variantes ativas", () => {
    expect(
      priceFrom([
        variant({ priceCents: 500, active: false }),
        variant({ priceCents: 900 }),
        variant({ priceCents: 700 }),
      ]),
    ).toBe(700);
    expect(priceFrom([variant({ active: false })])).toBeNull();
  });

  it("SKUs são únicos para cada tamanho × material do mesmo produto", () => {
    const skus = SIZES.flatMap((size) =>
      MATERIALS.map((material) => skuFor("gato", size, material)),
    );
    expect(new Set(skus).size).toBe(SIZES.length * MATERIALS.length);
  });

  it("ordena por tamanho e material, sem perder variantes", () => {
    const all = SIZES.flatMap((size) =>
      MATERIALS.map((material) => variant({ size, material })),
    );
    fc.assert(
      fc.property(fc.shuffledSubarray(all), (subset) => {
        const sorted = sortVariants(subset);
        expect(sorted).toHaveLength(subset.length);
        const keys = sorted.map(
          (v) => SIZES.indexOf(v.size) * 10 + MATERIALS.indexOf(v.material),
        );
        expect(keys).toEqual([...keys].sort((a, b) => a - b));
      }),
    );
  });
});
