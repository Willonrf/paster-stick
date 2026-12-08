import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MATERIALS,
  SIZES,
  describeVariant,
  priceFrom,
  skuFor,
  sortVariants,
  type Variant,
  variantDimensions,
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

describe("medidas por formato (N6)", () => {
  it("o tamanho é o lado maior; o formato dá as medidas reais", () => {
    expect(variantDimensions("QUADRADO", "8x8")).toBe("8 × 8 cm");
    expect(variantDimensions("RETANGULAR_RETRATO", "5x5")).toBe("3,75 × 5 cm");
    expect(variantDimensions("RETANGULAR_PAISAGEM", "12x12")).toBe("12 × 9 cm");
    expect(variantDimensions("REDONDO", "12x12")).toBe("⌀ 12 cm");
  });

  it("variante gravada fora do catálogo: valor desconhecido aparece como veio", () => {
    expect(
      describeVariant({
        format: "RETANGULAR_RETRATO",
        size: "8x8",
        material: "HOLOGRAFICO",
      }),
    ).toBe("6 × 8 cm · Holográfico");
    expect(
      describeVariant({ format: "OVAL", size: "8x8", material: "PAPEL" }),
    ).toBe("8 cm · PAPEL");
    expect(
      describeVariant({
        format: "REDONDO",
        size: "20x20",
        material: "VINIL_FOSCO",
      }),
    ).toBe("20x20 · Vinil fosco");
  });
});
