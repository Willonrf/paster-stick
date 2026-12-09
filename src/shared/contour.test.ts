import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  alphaMask,
  bounds,
  convexHull,
  isSimplePolygon,
  pathData,
  pointInPolygon,
  signedArea,
  traceBoundaries,
  traceContour,
  type Mask,
} from "./contour";

function maskFrom(rows: string[]): Mask {
  const height = rows.length;
  const width = rows[0].length;
  const data = new Uint8Array(width * height);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => (data[y * width + x] = c === "#" ? 1 : 0)),
  );
  return { width, height, data };
}

/** Desenha discos e retângulos numa máscara. */
function blobs(
  width: number,
  height: number,
  shapes: { x: number; y: number; r: number; square: boolean }[],
): Mask {
  const data = new Uint8Array(width * height);
  for (const s of shapes) {
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const inside = s.square
          ? Math.abs(x - s.x) <= s.r && Math.abs(y - s.y) <= s.r / 2
          : (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r * s.r;
        if (inside) data[y * width + x] = 1;
      }
    }
  }
  return { width, height, data };
}

const artPixels = (mask: Mask) => {
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < mask.data.length; i++) {
    if (mask.data[i]) {
      pts.push({
        x: (i % mask.width) + 0.5,
        y: Math.floor(i / mask.width) + 0.5,
      });
    }
  }
  return pts;
};

describe("contorno da arte", () => {
  it("máscara pelo alfa", () => {
    const rgba = new Uint8Array([0, 0, 0, 255, 0, 0, 0, 10]);
    expect([...alphaMask(rgba, 2, 1).data]).toEqual([1, 0]);
  });

  it("contorno de um quadrado: horário, sem pontos no meio dos lados", () => {
    const [loop] = traceBoundaries(maskFrom(["##", "##"]));
    expect(loop).toHaveLength(4);
    expect(signedArea(loop)).toBe(4);
  });

  it("buraco sai com área negativa", () => {
    const loops = traceBoundaries(maskFrom(["###", "#.#", "###"]));
    expect(loops.map(signedArea).sort()).toEqual([-1, 9]);
  });

  it("sela (toque na diagonal) fica ligada", () => {
    const loops = traceBoundaries(maskFrom(["#.", ".#"]));
    expect(loops).toHaveLength(1);
  });

  it("partes distantes viram uma peça pelo fecho convexo", () => {
    const mask = blobs(120, 40, [
      { x: 15, y: 20, r: 8, square: false },
      { x: 105, y: 20, r: 8, square: false },
    ]);
    const contour = traceContour(mask, { offset: 3 })!;
    expect(contour.parts).toBe(2);
    expect(isSimplePolygon(contour.polygon)).toBe(true);
  });

  it("fresta estreita é tapada pela ponte", () => {
    // duas barras separadas por 6 px: com borda de 2 e ponte de 4, uma peça
    const mask = blobs(60, 60, [
      { x: 20, y: 30, r: 10, square: true },
      { x: 42, y: 30, r: 10, square: true },
    ]);
    expect(traceContour(mask, { offset: 2, bridge: 4 })!.parts).toBe(1);
  });

  it("sem arte, sem contorno", () => {
    expect(traceContour(maskFrom(["...", "..."]), { offset: 2 })).toBeNull();
  });

  it("fecho convexo e caminho SVG", () => {
    const hull = convexHull([
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 1, y: 1 },
      { x: 2, y: 2 },
      { x: 0, y: 2 },
    ]);
    expect(hull).toHaveLength(4);
    expect(signedArea(hull)).toBeGreaterThan(0);
    expect(
      pathData([
        { x: 0, y: 0 },
        { x: 1.234, y: 0 },
        { x: 1, y: 1 },
      ]),
    ).toBe("M0 0L1.23 0L1 1Z");
    expect(bounds(hull)).toEqual({ x: 0, y: 0, width: 2, height: 2 });
  });

  it("propriedade: fechado, simples, contém a arte e respeita a borda", () => {
    const shape = fc.record({
      x: fc.integer({ min: 8, max: 72 }),
      y: fc.integer({ min: 8, max: 72 }),
      r: fc.integer({ min: 2, max: 14 }),
      square: fc.boolean(),
    });
    fc.assert(
      fc.property(
        fc.array(shape, { minLength: 1, maxLength: 4 }),
        fc.integer({ min: 2, max: 8 }),
        fc.integer({ min: 0, max: 4 }),
        (shapes, offset, bridge) => {
          const mask = blobs(80, 80, shapes);
          const epsilon = 1;
          const contour = traceContour(mask, { offset, bridge, epsilon })!;
          const { polygon } = contour;
          expect(polygon.length).toBeGreaterThanOrEqual(3);
          expect(isSimplePolygon(polygon)).toBe(true);
          const art = artPixels(mask);
          for (const p of art) expect(pointInPolygon(p, polygon)).toBe(true);
          // nenhum vértice do corte fica mais perto da arte que a borda
          // (menos a simplificação e meio pixel de arredondamento)
          for (const v of polygon) {
            const nearest = Math.min(
              ...art.map((p) => Math.hypot(p.x - v.x, p.y - v.y)),
            );
            expect(nearest).toBeGreaterThanOrEqual(offset - epsilon - 0.75);
          }
        },
      ),
      { numRuns: 60 },
    );
  });
});
