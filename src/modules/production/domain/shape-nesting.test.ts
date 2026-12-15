import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Point } from "@/shared/contour";
import {
  fillLastSheet,
  layoutSheets,
  sheetUsage,
  type Piece,
  type Placement,
  type SheetArea,
} from "./nesting";
import { turnPoint, type Turn } from "./shape-nesting";

const AREA: SheetArea = { width: 174, height: 260, gap: 4 };

const turnOf = (p: Placement) =>
  (((p.rotated ? 1 : 0) + (p.flipped ? 2 : 0)) % 4) as Turn;

/** Linha de corte da peça já na folha. */
function placed(p: Placement, piece: Piece): Point[] {
  const outline = piece.outline ?? [
    { x: 0, y: 0 },
    { x: piece.width, y: 0 },
    { x: piece.width, y: piece.height },
    { x: 0, y: piece.height },
  ];
  return outline.map((q) => {
    const t = turnPoint(q, piece.width, piece.height, turnOf(p));
    return { x: p.x + t.x, y: p.y + t.y };
  });
}

function segmentDistance(a: Point, b: Point, c: Point, d: Point) {
  const toSeg = (p: Point, s: Point, e: Point) => {
    const dx = e.x - s.x;
    const dy = e.y - s.y;
    const len = dx * dx + dy * dy;
    const t = len
      ? Math.max(0, Math.min(1, ((p.x - s.x) * dx + (p.y - s.y) * dy) / len))
      : 0;
    return Math.hypot(p.x - (s.x + t * dx), p.y - (s.y + t * dy));
  };
  return Math.min(
    toSeg(a, c, d),
    toSeg(b, c, d),
    toSeg(c, a, b),
    toSeg(d, a, b),
  );
}

function inside(p: Point, poly: Point[]) {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i];
    const b = poly[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    ) {
      hit = !hit;
    }
  }
  return hit;
}

/** Menor distância entre duas linhas fechadas (0 se uma entra na outra). */
function distance(a: Point[], b: Point[]) {
  if (inside(a[0], b) || inside(b[0], a)) return 0;
  let best = Infinity;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < b.length; j++) {
      best = Math.min(
        best,
        segmentDistance(
          a[i],
          a[(i + 1) % a.length],
          b[j],
          b[(j + 1) % b.length],
        ),
      );
    }
  }
  return best;
}

function checkShapes(pieces: Piece[], area: SheetArea) {
  const sheets = layoutSheets(pieces, area);
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const ids = sheets.flatMap((s) => s.placements.map((p) => p.id)).sort();
  expect(ids).toEqual(pieces.map((p) => p.id).sort());
  for (const sheet of sheets) {
    const polys = sheet.placements.map((p) => placed(p, byId.get(p.id)!));
    for (const poly of polys) {
      for (const q of poly) {
        expect(q.x).toBeGreaterThanOrEqual(-1e-6);
        expect(q.y).toBeGreaterThanOrEqual(-1e-6);
        expect(q.x).toBeLessThanOrEqual(area.width + 1e-6);
        expect(q.y).toBeLessThanOrEqual(area.height + 1e-6);
      }
    }
    polys.forEach((a, i) =>
      polys.slice(i + 1).forEach((b) => {
        expect(distance(a, b)).toBeGreaterThanOrEqual(area.gap - 1e-6);
      }),
    );
  }
  return sheets;
}

/** Triângulo retângulo na caixa w × h (metade da caixa vazia). */
const triangle = (id: string, size: number): Piece => {
  const outline = [
    { x: 0, y: 0 },
    { x: size, y: size },
    { x: 0, y: size },
  ];
  return { id, width: size, height: size, outline, area: (size * size) / 2 };
};

/** Estrela de 5 pontas inscrita na caixa. */
function star(id: string, size: number, inner = 0.45): Piece {
  const outline: Point[] = [];
  for (let i = 0; i < 10; i++) {
    const r = ((i % 2 ? inner : 1) * size) / 2;
    const a = (Math.PI * i) / 5 - Math.PI / 2;
    outline.push({
      x: size / 2 + r * Math.cos(a),
      y: size / 2 + r * Math.sin(a),
    });
  }
  const xs = outline.map((p) => p.x);
  const ys = outline.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const moved = outline.map((p) => ({ x: p.x - minX, y: p.y - minY }));
  return {
    id,
    width: Math.max(...xs) - minX,
    height: Math.max(...ys) - minY,
    outline: moved,
  };
}

describe("encaixe pela forma (contorno)", () => {
  it("triângulos se encaixam de ponta-cabeça: menos folhas que pela caixa", () => {
    const pieces = Array.from({ length: 20 }, (_, i) => triangle(`t${i}`, 70));
    // pela caixa: 2 × 3 = 6 por folha → 4 folhas
    const sheets = checkShapes(pieces, AREA);
    expect(sheets.map((s) => s.placements.length)).toEqual([10, 10]);
    expect(sheets[0].placements.some((p) => p.flipped)).toBe(true);
    // aproveitamento pela área do corte, nunca acima de 100%
    expect(sheetUsage(sheets[0], AREA)).toBeCloseTo(
      (10 * 2450) / (174 * 260),
      6,
    );
  });

  it("estrelas: mais por folha que as caixas", () => {
    const of = (size: number, n: number) =>
      Array.from({ length: n }, (_, i) => star(`s${size}-${i}`, size));
    // caixas: 6 de 8 cm e 2 de 12 cm por folha
    expect(checkShapes(of(84, 14), AREA)).toHaveLength(2);
    expect(checkShapes(of(124, 6), AREA)).toHaveLength(2);
  });

  it("caixas comuns continuam no MaxRects (a grade não perde espaço)", () => {
    const squares = Array.from({ length: 6 }, (_, i) => ({
      id: `q${i}`,
      width: 84,
      height: 84,
    }));
    const tri = triangle("t", 30);
    const sheets = checkShapes([...squares, tri], AREA);
    expect(sheets).toHaveLength(2);
  });

  it("sugere o que ainda cabe entre as formas da última folha", () => {
    const pieces = Array.from({ length: 3 }, (_, i) => triangle(`t${i}`, 70));
    const [sheet] = layoutSheets(pieces, AREA);
    const extra = Array.from({ length: 12 }, (_, i) => triangle(`e${i}`, 70));
    expect(fillLastSheet(sheet, extra, AREA)).toHaveLength(7);
    // caixa grande demais para o que sobra
    expect(
      fillLastSheet(sheet, [{ id: "big", width: 170, height: 200 }], AREA),
    ).toEqual([]);
  });

  it("formas aleatórias nunca se sobrepõem e respeitam a folga", () => {
    const shape = fc.record({
      size: fc.integer({ min: 20, max: 120 }),
      inner: fc.double({ min: 0.3, max: 0.95, noNaN: true }),
      quantity: fc.integer({ min: 1, max: 6 }),
    });
    fc.assert(
      fc.property(fc.array(shape, { minLength: 1, maxLength: 4 }), (items) => {
        const pieces = items.flatMap((it, i) =>
          Array.from({ length: it.quantity }, (_, k) =>
            star(`p${i}-${k}`, it.size, it.inner),
          ),
        );
        // mesma linha para as unidades do item (como no lote)
        items.forEach((_, i) => {
          const same = pieces.filter((p) => p.id.startsWith(`p${i}-`));
          same.forEach((p) => (p.outline = same[0].outline));
        });
        checkShapes(pieces, AREA);
      }),
      { numRuns: 20 },
    );
  }, 60_000);

  it("lote cheio de contornos variados sai rápido", () => {
    const pieces = Array.from({ length: 100 }, (_, i) => {
      const base = star(`x${i % 10}`, 40 + (i % 10) * 8, 0.4 + (i % 10) * 0.05);
      return { ...base, id: `x${i}` };
    });
    const shared = new Map<number, Point[]>();
    pieces.forEach((p, i) => {
      const k = i % 10;
      if (!shared.has(k)) shared.set(k, p.outline!);
      p.outline = shared.get(k);
    });
    const start = performance.now();
    layoutSheets(pieces, AREA);
    // ~0,4 s sem a instrumentação de cobertura
    expect(performance.now() - start).toBeLessThan(5000);
  }, 20_000);
});
