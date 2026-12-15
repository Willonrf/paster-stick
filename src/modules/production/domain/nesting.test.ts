import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  fillLastSheet,
  layoutSheets,
  naiveLayout,
  sheetUsage,
  type Piece,
  type SheetArea,
} from "./nesting";

const AREA: SheetArea = { width: 180, height: 267, gap: 4 };

function checkLayout(pieces: Piece[], area: SheetArea) {
  const sheets = layoutSheets(pieces, area);
  const ids = sheets.flatMap((s) => s.placements.map((p) => p.id)).sort();
  expect(ids).toEqual(pieces.map((p) => p.id).sort());
  for (const sheet of sheets) {
    for (const p of sheet.placements) {
      expect(p.x).toBeGreaterThanOrEqual(-1e-6);
      expect(p.y).toBeGreaterThanOrEqual(-1e-6);
      expect(p.x + p.width).toBeLessThanOrEqual(area.width + 1e-6);
      expect(p.y + p.height).toBeLessThanOrEqual(area.height + 1e-6);
      const piece = pieces.find((q) => q.id === p.id)!;
      expect([p.width, p.height].sort()).toEqual(
        [piece.width, piece.height].sort(),
      );
    }
    sheet.placements.forEach((a, i) =>
      sheet.placements.slice(i + 1).forEach((b) => {
        // separadas pelo menos pelo gap em x ou em y
        const apart =
          a.x + a.width + area.gap <= b.x + 1e-6 ||
          b.x + b.width + area.gap <= a.x + 1e-6 ||
          a.y + a.height + area.gap <= b.y + 1e-6 ||
          b.y + b.height + area.gap <= a.y + 1e-6;
        expect(apart).toBe(true);
      }),
    );
  }
  expect(sheets.length).toBeLessThanOrEqual(naiveLayout(pieces, area).length);
  return sheets;
}

describe("montagem do lote", () => {
  it("quadrado de 12 cm com sangria: 2 por folha A4", () => {
    const pieces = Array.from({ length: 5 }, (_, i) => ({
      id: `q${i}`,
      width: 124,
      height: 124,
    }));
    const sheets = checkLayout(pieces, AREA);
    expect(sheets.map((s) => s.placements.length)).toEqual([2, 2, 1]);
    expect(sheetUsage(sheets[0], AREA)).toBeCloseTo(
      (2 * 124 * 124) / (180 * 267),
      6,
    );
  });

  it("gira para caber: retângulo deitado", () => {
    const [sheet] = checkLayout([{ id: "r", width: 260, height: 100 }], AREA);
    expect(sheet.placements[0]).toMatchObject({
      rotated: true,
      width: 100,
      height: 260,
    });
  });

  it("peça maior que a folha é recusada", () => {
    expect(() =>
      layoutSheets([{ id: "g", width: 300, height: 300 }], AREA),
    ).toThrow("g não cabe");
  });

  it("mistura de tamanhos aproveita os vãos", () => {
    const pieces = [
      ...Array.from({ length: 2 }, (_, i) => ({
        id: `g${i}`,
        width: 124,
        height: 124,
      })),
      ...Array.from({ length: 5 }, (_, i) => ({
        id: `p${i}`,
        width: 50,
        height: 50,
      })),
    ];
    // 2 grandes empilhados (128 × 252 mm com a folga) e 5 pequenos na faixa
    // de 52 mm ao lado: uma folha só
    expect(checkLayout(pieces, AREA)).toHaveLength(1);
  });

  it("sugere o que cabe na última folha", () => {
    const [sheet] = layoutSheets([{ id: "g", width: 124, height: 124 }], AREA);
    const extra = Array.from({ length: 6 }, (_, i) => ({
      id: `e${i}`,
      width: 84,
      height: 84,
    }));
    // embaixo do grande sobram 180 × 139 mm: dois de 84 lado a lado
    expect(fillLastSheet(sheet, extra, AREA)).toEqual(["e0", "e1"]);
  });

  it("propriedade: sem sobreposição, dentro da área, cada peça uma vez e nunca pior que o ingênuo", () => {
    const piece = fc.record({
      width: fc.integer({ min: 20, max: 180 }),
      height: fc.integer({ min: 20, max: 180 }),
    });
    fc.assert(
      fc.property(
        fc.array(piece, { minLength: 1, maxLength: 30 }),
        fc.constantFrom(0, 2, 4),
        (sizes, gap) => {
          const pieces = sizes.map((s, i) => ({ id: `p${i}`, ...s }));
          checkLayout(pieces, { ...AREA, gap });
        },
      ),
      { numRuns: 150 },
    );
  });
});
