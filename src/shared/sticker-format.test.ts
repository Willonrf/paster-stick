import { describe, expect, it } from "vitest";
import {
  dimensionsLabel,
  dimensionsMm,
  masterArtwork,
  matchesFormat,
} from "./sticker-format";

describe("formatos do adesivo (N6)", () => {
  it("medidas reais a partir do lado maior", () => {
    expect(dimensionsLabel("QUADRADO", 80)).toBe("8 × 8 cm");
    expect(dimensionsLabel("RETANGULAR_RETRATO", 50)).toBe("3,75 × 5 cm");
    expect(dimensionsLabel("RETANGULAR_RETRATO", 120)).toBe("9 × 12 cm");
    expect(dimensionsLabel("RETANGULAR_PAISAGEM", 80)).toBe("8 × 6 cm");
    expect(dimensionsLabel("REDONDO", 120)).toBe("⌀ 12 cm");
    expect(dimensionsMm("RETANGULAR_PAISAGEM", 120)).toEqual({
      width: 120,
      height: 90,
    });
  });

  it("arte-mestre: maior tamanho + 2 mm de sangria por lado, em 300 dpi", () => {
    expect(masterArtwork("QUADRADO").px).toEqual({ width: 1465, height: 1465 });
    expect(masterArtwork("REDONDO").px).toEqual({ width: 1465, height: 1465 });
    expect(masterArtwork("RETANGULAR_RETRATO").px).toEqual({
      width: 1111,
      height: 1465,
    });
    expect(masterArtwork("RETANGULAR_PAISAGEM").px).toEqual({
      width: 1465,
      height: 1111,
    });
  });

  it("proporção com tolerância de 1%", () => {
    expect(matchesFormat("QUADRADO", { width: 2000, height: 2000 })).toBe(true);
    expect(matchesFormat("QUADRADO", { width: 2000, height: 1985 })).toBe(true);
    expect(matchesFormat("QUADRADO", { width: 2000, height: 1960 })).toBe(
      false,
    );
    // 94 × 124 mm (retrato com sangria) ≈ 0,758
    expect(
      matchesFormat("RETANGULAR_RETRATO", { width: 1111, height: 1465 }),
    ).toBe(true);
    expect(
      matchesFormat("RETANGULAR_RETRATO", { width: 1465, height: 1111 }),
    ).toBe(false);
    // 3:4 exato sem sangria fica fora (0,75 vs 0,758 = 1,06%)
    expect(
      matchesFormat("RETANGULAR_RETRATO", { width: 300, height: 400 }),
    ).toBe(false);
    expect(
      matchesFormat("RETANGULAR_PAISAGEM", { width: 124, height: 94 }),
    ).toBe(true);
  });
});
