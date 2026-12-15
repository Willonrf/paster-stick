/**
 * Montagem do lote de impressão (D6): distribui as peças (uma por unidade)
 * nas folhas com o menor desperdício de papel adesivo, em milímetros.
 *
 * MaxRects (melhor encaixe pelo lado menor, com rotação de 90°, peças
 * maiores primeiro, em várias folhas) comparado com a distribuição ingênua
 * (prateleiras, uma peça por vez na ordem): vale a que usar menos folhas.
 * Com peças de contorno, entra também o encaixe pela forma
 * (`shape-nesting.ts`): vale o que usar menos folhas; no empate, a forma
 * (mais justa, deixa mais lugar livre), salvo se a caixa esvaziar mais a
 * última folha.
 */

import type { Point } from "@/shared/contour";
import {
  ShapeBin,
  ShapeCache,
  shapeLayout,
  type ShapePlacement,
  type Turn,
} from "./shape-nesting";

export interface Piece {
  id: string;
  width: number;
  height: number;
  /** Linha de corte na caixa (contorno); sem ela, a peça é a caixa. */
  outline?: Point[];
  /** Área que conta no aproveitamento (padrão: a caixa). */
  area?: number;
}

export interface Placement {
  id: string;
  x: number;
  y: number;
  /** Medidas já na posição da folha (trocadas se girou). */
  width: number;
  height: number;
  /** Um quarto de volta no sentido horário. */
  rotated: boolean;
  /** Meia volta a mais (só no encaixe pela forma). */
  flipped?: boolean;
  outline?: Point[];
  area?: number;
}

export interface Sheet {
  placements: Placement[];
}

/** Área útil da folha (dentro da margem e das marcas) e espaço entre peças. */
export interface SheetArea {
  width: number;
  height: number;
  gap: number;
}

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

const EPS = 1e-9;

/** A peça cabe na área útil (em pé ou deitada)? */
export const fitsSheet = (piece: Piece, area: SheetArea) =>
  (piece.width <= area.width + EPS && piece.height <= area.height + EPS) ||
  (piece.height <= area.width + EPS && piece.width <= area.height + EPS);

/** Uma folha do MaxRects: retângulos livres, com as peças infladas pelo gap. */
class Bin {
  free: Rect[];
  placements: Placement[] = [];
  constructor(private area: SheetArea) {
    // A folga vai à direita e embaixo de cada peça: a área ganha uma folga
    this.free = [
      {
        x: 0,
        y: 0,
        width: area.width + area.gap,
        height: area.height + area.gap,
      },
    ];
  }

  /** Melhor posição (lado menor que sobra), ou null. */
  find(piece: Piece) {
    const g = this.area.gap;
    let best: { rect: Rect; rotated: boolean; score: [number, number] } | null =
      null;
    for (const rotated of [false, true]) {
      const w = (rotated ? piece.height : piece.width) + g;
      const h = (rotated ? piece.width : piece.height) + g;
      for (const f of this.free) {
        if (w > f.width + EPS || h > f.height + EPS) continue;
        const short = Math.min(f.width - w, f.height - h);
        const long = Math.max(f.width - w, f.height - h);
        if (
          !best ||
          short < best.score[0] - EPS ||
          (Math.abs(short - best.score[0]) <= EPS && long < best.score[1])
        ) {
          best = {
            rect: { x: f.x, y: f.y, width: w, height: h },
            rotated,
            score: [short, long],
          };
        }
      }
    }
    return best;
  }

  place(piece: Piece, found: NonNullable<ReturnType<Bin["find"]>>) {
    const g = this.area.gap;
    const used = found.rect;
    this.placements.push({
      id: piece.id,
      x: used.x,
      y: used.y,
      width: used.width - g,
      height: used.height - g,
      rotated: found.rotated,
    });
    const next: Rect[] = [];
    for (const f of this.free) {
      if (
        used.x >= f.x + f.width - EPS ||
        used.x + used.width <= f.x + EPS ||
        used.y >= f.y + f.height - EPS ||
        used.y + used.height <= f.y + EPS
      ) {
        next.push(f);
        continue;
      }
      // Divide o livre nos até 4 pedaços que sobram em volta da peça
      if (used.x > f.x + EPS) next.push({ ...f, width: used.x - f.x });
      if (used.x + used.width < f.x + f.width - EPS) {
        next.push({
          ...f,
          x: used.x + used.width,
          width: f.x + f.width - (used.x + used.width),
        });
      }
      if (used.y > f.y + EPS) next.push({ ...f, height: used.y - f.y });
      if (used.y + used.height < f.y + f.height - EPS) {
        next.push({
          ...f,
          y: used.y + used.height,
          height: f.y + f.height - (used.y + used.height),
        });
      }
    }
    // Tira os livres contidos em outros
    this.free = next.filter(
      (a, i) =>
        !next.some(
          (b, j) =>
            j !== i &&
            a.x >= b.x - EPS &&
            a.y >= b.y - EPS &&
            a.x + a.width <= b.x + b.width + EPS &&
            a.y + a.height <= b.y + b.height + EPS &&
            (j < i ||
              a.x !== b.x ||
              a.y !== b.y ||
              a.width !== b.width ||
              a.height !== b.height),
        ),
    );
  }
}

function maxRects(pieces: Piece[], area: SheetArea): Sheet[] {
  const order = [...pieces].sort(
    (a, b) =>
      Math.max(b.width, b.height) - Math.max(a.width, a.height) ||
      b.width * b.height - a.width * a.height,
  );
  const bins: Bin[] = [];
  for (const piece of order) {
    let target: {
      bin: Bin;
      found: NonNullable<ReturnType<Bin["find"]>>;
    } | null = null;
    for (const bin of bins) {
      const found = bin.find(piece);
      if (
        found &&
        (!target ||
          found.score[0] < target.found.score[0] - EPS ||
          (Math.abs(found.score[0] - target.found.score[0]) <= EPS &&
            found.score[1] < target.found.score[1]))
      ) {
        target = { bin, found };
      }
    }
    if (!target) {
      const bin = new Bin(area);
      bins.push(bin);
      target = { bin, found: bin.find(piece)! };
    }
    target.bin.place(piece, target.found);
  }
  return bins.map((b) => ({ placements: b.placements }));
}

/** Distribuição ingênua: prateleiras, uma peça por vez, na ordem dada. */
export function naiveLayout(pieces: Piece[], area: SheetArea): Sheet[] {
  const sheets: Sheet[] = [];
  let sheet: Sheet | null = null;
  let x = 0;
  let y = 0;
  let row = 0;
  for (const piece of pieces) {
    // Em pé se couber; senão deitada
    const upright =
      piece.width <= area.width + EPS && piece.height <= area.height + EPS;
    const w = upright ? piece.width : piece.height;
    const h = upright ? piece.height : piece.width;
    if (sheet && x + w > area.width + EPS) {
      x = 0;
      y += row + area.gap;
      row = 0;
    }
    if (!sheet || y + h > area.height + EPS) {
      sheet = { placements: [] };
      sheets.push(sheet);
      x = 0;
      y = 0;
      row = 0;
    }
    sheet.placements.push({
      id: piece.id,
      x,
      y,
      width: w,
      height: h,
      rotated: !upright,
    });
    x += w + area.gap;
    row = Math.max(row, h);
  }
  return sheets;
}

/**
 * Distribui as peças nas folhas. Peça maior que a área útil é recusada
 * (lança erro com o id). Folhas mais cheias primeiro.
 */
export function layoutSheets(pieces: Piece[], area: SheetArea): Sheet[] {
  const tooBig = pieces.find((p) => !fitsSheet(p, area));
  if (tooBig) {
    throw new Error(`Peça ${tooBig.id} não cabe na área útil da folha`);
  }
  if (pieces.length === 0) return [];
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const withShape = (sheets: Sheet[]) =>
    sheets.map((s) => ({
      placements: s.placements.map((p) => {
        const piece = byId.get(p.id)!;
        return {
          ...p,
          ...(piece.outline ? { outline: piece.outline } : {}),
          ...(piece.area !== undefined ? { area: piece.area } : {}),
        };
      }),
    }));
  const packed = maxRects(pieces, area);
  const naive = naiveLayout(pieces, area);
  let best = withShape(naive.length < packed.length ? naive : packed);
  if (pieces.some((p) => p.outline)) {
    const shaped = shapeLayout(pieces, area);
    if (shaped) {
      const candidate = withShape(shaped.map(fromShape));
      const emptiest = (sheets: Sheet[]) =>
        Math.min(...sheets.map((s) => used(s)));
      if (
        candidate.length < best.length ||
        (candidate.length === best.length &&
          emptiest(candidate) <= emptiest(best) + EPS)
      ) {
        best = candidate;
      }
    }
  }
  return [...best].sort((a, b) => used(b) - used(a));
}

const fromShape = (placements: ShapePlacement[]): Sheet => ({
  placements: placements.map(({ turn, ...p }) => ({
    ...p,
    rotated: turn % 2 === 1,
    ...(turn >= 2 ? { flipped: true } : {}),
  })),
});

const turnOf = (p: Placement): Turn =>
  (((p.rotated ? 1 : 0) + (p.flipped ? 2 : 0)) % 4) as Turn;

const used = (sheet: Sheet) =>
  sheet.placements.reduce((s, p) => s + (p.area ?? p.width * p.height), 0);

/** Aproveitamento da folha: área das peças / área útil (0 a 1). */
export function sheetUsage(sheet: Sheet, area: SheetArea) {
  return used(sheet) / (area.width * area.height);
}

/**
 * Quais peças extras cabem na última folha sem abrir outra (sugestão de
 * itens pendentes para completar o lote), na ordem dada.
 */
export function fillLastSheet(
  sheet: Sheet,
  candidates: Piece[],
  area: SheetArea,
): string[] {
  if (
    sheet.placements.some((p) => p.outline) ||
    candidates.some((c) => c.outline)
  ) {
    const bin = new ShapeBin(area, new ShapeCache(area.gap));
    for (const p of sheet.placements) {
      const quarter = p.rotated;
      bin.occupy(
        {
          id: p.id,
          width: quarter ? p.height : p.width,
          height: quarter ? p.width : p.height,
          outline: p.outline,
        },
        {
          id: p.id,
          x: p.x,
          y: p.y,
          width: p.width,
          height: p.height,
          turn: turnOf(p),
        },
      );
    }
    const fits: string[] = [];
    for (const piece of candidates) {
      const found = bin.find(piece);
      if (!found) continue;
      bin.place(piece, found);
      fits.push(piece.id);
    }
    return fits;
  }
  const bin = new Bin(area);
  for (const p of sheet.placements) {
    const piece = { id: p.id, width: p.width, height: p.height };
    // Reocupa exatamente o lugar das peças já postas
    bin.place(piece, {
      rect: {
        x: p.x,
        y: p.y,
        width: p.width + area.gap,
        height: p.height + area.gap,
      },
      rotated: false,
      score: [0, 0],
    });
  }
  const fits: string[] = [];
  for (const piece of candidates) {
    const found = bin.find(piece);
    if (!found) continue;
    bin.place(piece, found);
    fits.push(piece.id);
  }
  return fits;
}
