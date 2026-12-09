import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  ROTATIONS,
  effectiveDpi,
  framingProblem,
  fullFraming,
  rotatedSize,
} from "./framing";
import { FORMATS, masterArtwork } from "./sticker-format";

describe("enquadramento", () => {
  it("girar 90° troca largura e altura", () => {
    expect(rotatedSize({ width: 300, height: 200 }, 90)).toEqual({
      width: 200,
      height: 300,
    });
    expect(rotatedSize({ width: 300, height: 200 }, 180)).toEqual({
      width: 300,
      height: 200,
    });
  });

  it("o recorte inteiro de uma foto paisagem no quadrado é o centro", () => {
    expect(fullFraming("QUADRADO", { width: 3000, height: 2000 })).toEqual({
      x: 500,
      y: 0,
      width: 2000,
      height: 2000,
      rotation: 0,
    });
  });

  it("aceita o recorte cheio de uma imagem grande e calcula o dpi", () => {
    const framing = fullFraming("QUADRADO", { width: 3000, height: 2000 });
    expect(
      framingProblem({
        format: "QUADRADO",
        kind: "PNG",
        size: { width: 3000, height: 2000 },
        framing,
      }),
    ).toBeNull();
    expect(effectiveDpi("QUADRADO", framing)).toBe(409);
  });

  it("recusa recorte com menos de 300 dpi no PNG, mas não no SVG", () => {
    const size = { width: 1000, height: 1000 };
    const framing = fullFraming("QUADRADO", size);
    expect(
      framingProblem({ format: "QUADRADO", kind: "PNG", size, framing }),
    ).toMatch(/Resolução baixa no recorte: 204 dpi/);
    expect(
      framingProblem({ format: "QUADRADO", kind: "SVG", size, framing }),
    ).toBeNull();
  });

  it("recusa recorte fora da imagem ou fora da proporção", () => {
    const size = { width: 4000, height: 4000 };
    expect(
      framingProblem({
        format: "QUADRADO",
        kind: "PNG",
        size,
        framing: { x: 3000, y: 0, width: 2000, height: 2000, rotation: 0 },
      }),
    ).toMatch(/passa da borda/);
    expect(
      framingProblem({
        format: "QUADRADO",
        kind: "PNG",
        size,
        framing: { x: 0, y: 0, width: 2000, height: 1600, rotation: 0 },
      }),
    ).toMatch(/proporção/);
    expect(
      framingProblem({
        format: "QUADRADO",
        kind: "PNG",
        size,
        framing: { x: 0, y: 0, width: 2000, height: 2000, rotation: 45 as 0 },
      }),
    ).toMatch(/Rotação/);
  });

  it("propriedade: o recorte cheio cabe na imagem e está na proporção, em qualquer rotação", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...FORMATS),
        fc.constantFrom(...ROTATIONS),
        fc.integer({ min: 1, max: 20000 }),
        fc.integer({ min: 1, max: 20000 }),
        (format, rotation, width, height) => {
          const framing = fullFraming(format, { width, height }, rotation);
          expect(
            framingProblem({
              format,
              kind: "SVG",
              size: { width, height },
              framing,
            }),
          ).toBeNull();
          const image = rotatedSize({ width, height }, rotation);
          // encosta em pelo menos um dos lados
          expect(
            Math.min(
              image.width - framing.width,
              image.height - framing.height,
            ),
          ).toBeCloseTo(0, 6);
          expect(framing.width / framing.height).toBeCloseTo(
            masterArtwork(format).ratio,
            9,
          );
        },
      ),
    );
  });
});

describe("borda do contorno", () => {
  const size = { width: 2000, height: 2000 };
  it("só no contorno, de 2 a 3 mm", () => {
    const base = fullFraming("CONTORNO", size);
    expect(
      framingProblem({
        format: "CONTORNO",
        kind: "PNG",
        size,
        framing: { ...base, outlineMm: 2.5 },
      }),
    ).toBeNull();
    expect(
      framingProblem({
        format: "CONTORNO",
        kind: "PNG",
        size,
        framing: { ...base, outlineMm: 5 },
      }),
    ).toMatch(/de 2 a 3 mm/);
    expect(
      framingProblem({
        format: "QUADRADO",
        kind: "PNG",
        size,
        framing: { ...fullFraming("QUADRADO", size), outlineMm: 2.5 },
      }),
    ).toMatch(/borda branca/);
  });
});
