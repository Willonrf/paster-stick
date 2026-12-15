import { dilate, type Mask, type Point } from "@/shared/contour";

/**
 * Encaixe pela forma (contorno, D1): as peças ocupam a área do corte, não a
 * caixa, e podem girar de 90° em 90° para se encaixar umas nas outras.
 *
 * A folha vira uma grade de CELL mm (bits por linha). Cada peça marca as
 * células que a linha de corte toca ou cobre e cresce `gap/2 + 1,42·CELL`
 * (distância euclidiana): duas peças sem célula em comum ficam a pelo menos
 * `gap` uma da outra (o ponto médio entre elas cairia numa célula das duas).
 * Posição: a mais baixa (depois a mais à esquerda), primeira folha que
 * couber, peças maiores primeiro.
 */

export const CELL = 0.5;
const EPS = 1e-9;

/** Giro no sentido horário, em quartos de volta. */
export type Turn = 0 | 1 | 2 | 3;

export interface ShapePiece {
  id: string;
  width: number;
  height: number;
  /** Linha de corte na caixa da peça (sem girar); sem ela, a caixa inteira. */
  outline?: Point[];
}

/** Ponto da peça (sem girar, caixa w × h) depois de girar `turn`. */
export function turnPoint(p: Point, w: number, h: number, turn: Turn): Point {
  switch (turn) {
    case 1:
      return { x: h - p.y, y: p.x };
    case 2:
      return { x: w - p.x, y: h - p.y };
    case 3:
      return { x: p.y, y: w - p.x };
    default:
      return p;
  }
}

const boxOf = (piece: ShapePiece): Point[] =>
  piece.outline ?? [
    { x: 0, y: 0 },
    { x: piece.width, y: 0 },
    { x: piece.width, y: piece.height },
    { x: 0, y: piece.height },
  ];

/** Linhas de bits da peça girada, relativas ao canto da caixa (em células). */
interface Footprint {
  turn: Turn;
  /** Caixa girada, em mm. */
  width: number;
  height: number;
  /** Limites da linha de corte na caixa girada, em mm. */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  /** Bits de cada linha; `run` = comprimento do primeiro trecho cheio. */
  rows: { dy: number; col: number; run: number; words: Uint32Array }[];
}

function footprint(piece: ShapePiece, turn: Turn, gap: number): Footprint {
  const pts = boxOf(piece).map((p) =>
    turnPoint(p, piece.width, piece.height, turn),
  );
  const quarter = turn % 2 === 1;
  const minX = Math.min(...pts.map((p) => p.x));
  const maxX = Math.max(...pts.map((p) => p.x));
  const minY = Math.min(...pts.map((p) => p.y));
  const maxY = Math.max(...pts.map((p) => p.y));
  const radius = gap / 2 / CELL + 1.42;
  const pad = Math.ceil(radius) + 2;
  const col0 = Math.floor(minX / CELL) - pad;
  const row0 = Math.floor(minY / CELL) - pad;
  const w = Math.ceil(maxX / CELL) + pad - col0 + 1;
  const h = Math.ceil(maxY / CELL) + pad - row0 + 1;
  const data = new Uint8Array(w * h);
  const mark = (x: number, y: number) => {
    const c = Math.floor(x / CELL) - col0;
    const r = Math.floor(y / CELL) - row0;
    if (c >= 0 && c < w && r >= 0 && r < h) data[r * w + c] = 1;
  };
  // Interior: células com o centro dentro (par-ímpar, por linha)
  for (let r = 0; r < h; r++) {
    const y = (row0 + r + 0.5) * CELL;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (a.y <= y !== b.y <= y) {
        xs.push(a.x + ((y - a.y) / (b.y - a.y)) * (b.x - a.x));
      }
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const from = Math.ceil(xs[i] / CELL - 0.5) - col0;
      const to = Math.floor(xs[i + 1] / CELL - 0.5) - col0;
      for (let c = Math.max(0, from); c <= Math.min(w - 1, to); c++) {
        data[r * w + c] = 1;
      }
    }
  }
  // Borda: toda célula que a linha de corte atravessa
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / (CELL / 4)) + 1;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      mark(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
    }
  }
  const grown: Mask = dilate({ width: w, height: h, data }, radius);
  const rows: Footprint["rows"] = [];
  for (let r = 0; r < h; r++) {
    const line = grown.data.subarray(r * w, (r + 1) * w);
    const first = line.indexOf(1);
    if (first < 0) continue;
    const last = line.lastIndexOf(1);
    const words = new Uint32Array(((last - first) >> 5) + 1);
    for (let c = first; c <= last; c++) {
      if (line[c]) words[(c - first) >> 5] |= 1 << ((c - first) & 31);
    }
    let run = 1;
    while (first + run <= last && line[first + run]) run++;
    rows.push({ dy: row0 + r, col: col0 + first, run, words });
  }
  // Testa primeiro a linha do meio (a que mais costuma bater)
  const mid = rows.length >> 1;
  rows.unshift(...rows.splice(mid, 1));
  return {
    turn,
    width: quarter ? piece.height : piece.width,
    height: quarter ? piece.width : piece.height,
    minX,
    maxX,
    minY,
    maxY,
    rows,
  };
}

export interface ShapeArea {
  width: number;
  height: number;
  gap: number;
}

export interface ShapePlacement {
  id: string;
  /** Canto da caixa girada, em mm. */
  x: number;
  y: number;
  width: number;
  height: number;
  turn: Turn;
}

/** Uma folha: ocupação em bits, com margem para a folga das peças. */
export class ShapeBin {
  readonly placements: ShapePlacement[] = [];
  private readonly margin: number;
  private readonly cols: number;
  private readonly rowsCount: number;
  private readonly stride: number;
  private readonly bits: Uint32Array;
  /** Onde a busca de cada pegada recomeça (a ocupação só cresce). */
  private readonly resume = new Map<Footprint, number>();

  constructor(
    private readonly area: ShapeArea,
    private readonly shapes: ShapeCache,
  ) {
    this.margin = Math.ceil(area.gap / 2 / CELL + 1.42) + 4;
    this.cols = Math.ceil(area.width / CELL) + 2 * this.margin;
    this.rowsCount = Math.ceil(area.height / CELL) + 2 * this.margin;
    this.stride = (this.cols >> 5) + 2;
    this.bits = new Uint32Array(this.stride * this.rowsCount);
  }

  private bit(row: number, c: number) {
    return (this.bits[row * this.stride + (c >> 5)] >>> (c & 31)) & 1;
  }

  /**
   * Bate com algo na posição? Devolve 0 se está livre; senão, quantas
   * posições à direita dá para pular: se o primeiro trecho de uma linha da
   * peça bate num trecho ocupado da folha, toda posição até passar dele
   * também bate.
   */
  private hits(f: Footprint, i: number, k: number) {
    for (const row of f.rows) {
      const g = i + row.col + this.margin;
      const line = k + row.dy + this.margin;
      const base = line * this.stride + (g >> 5);
      const s = g & 31;
      const { words } = row;
      for (let n = 0; n < words.length; n++) {
        const v = words[n];
        if (
          this.bits[base + n] & (v << s) ||
          (s && this.bits[base + n + 1] & (v >>> (32 - s)))
        ) {
          // Primeira célula ocupada sob o primeiro trecho da linha
          for (let c = g; c < g + row.run; c++) {
            if (!this.bit(line, c)) continue;
            let end = c;
            while (end + 1 < this.cols && this.bit(line, end + 1)) end++;
            return end - g + 1;
          }
          return 1;
        }
      }
    }
    return 0;
  }

  private stamp(f: Footprint, i: number, k: number) {
    for (const row of f.rows) {
      const g = i + row.col + this.margin;
      const base = (k + row.dy + this.margin) * this.stride + (g >> 5);
      const s = g & 31;
      row.words.forEach((v, n) => {
        this.bits[base + n] |= v << s;
        if (s) this.bits[base + n + 1] |= v >>> (32 - s);
      });
    }
  }

  /** Faixa de posições (em células) com a linha de corte dentro da área. */
  private range(f: Footprint) {
    return {
      i0: Math.ceil(-f.minX / CELL - EPS),
      i1: Math.floor((this.area.width - f.maxX) / CELL + EPS),
      k0: Math.ceil(-f.minY / CELL - EPS),
      k1: Math.floor((this.area.height - f.maxY) / CELL + EPS),
    };
  }

  /** Primeira posição livre (mais baixa, depois mais à esquerda). */
  private scan(f: Footprint) {
    const { i0, i1, k0, k1 } = this.range(f);
    if (i1 < i0 || k1 < k0) return null;
    const span = i1 - i0 + 1;
    const total = span * (k1 - k0 + 1);
    for (let at = this.resume.get(f) ?? 0; at < total;) {
      const k = k0 + Math.floor(at / span);
      const i = i0 + (at % span);
      const skip = this.hits(f, i, k);
      if (!skip) {
        this.resume.set(f, at);
        return { i, k };
      }
      // O pulo não passa da linha (a próxima recomeça do começo)
      at += Math.min(skip, span - (at % span));
    }
    this.resume.set(f, total);
    return null;
  }

  /** Melhor giro para a peça: o fundo do corte mais alto, depois à esquerda. */
  find(piece: ShapePiece) {
    let best: { f: Footprint; i: number; k: number; score: number[] } | null =
      null;
    for (const f of this.shapes.get(piece)) {
      const at = this.scan(f);
      if (!at) continue;
      const score = [at.k * CELL + f.maxY, at.i * CELL + f.minX];
      if (
        !best ||
        score[0] < best.score[0] - EPS ||
        (Math.abs(score[0] - best.score[0]) <= EPS && score[1] < best.score[1])
      ) {
        best = { f, ...at, score };
      }
    }
    return best;
  }

  place(piece: ShapePiece, found: NonNullable<ReturnType<ShapeBin["find"]>>) {
    this.stamp(found.f, found.i, found.k);
    this.placements.push({
      id: piece.id,
      x: found.i * CELL,
      y: found.k * CELL,
      width: found.f.width,
      height: found.f.height,
      turn: found.f.turn,
    });
  }

  /**
   * Ocupa o lugar de uma peça já posta em qualquer posição (em mm): carimba
   * nas células vizinhas em x e y, o que cobre qualquer fração de célula.
   */
  occupy(piece: ShapePiece, at: ShapePlacement) {
    const f = this.shapes.get(piece).find((s) => s.turn === at.turn);
    if (!f) return;
    const fi = Math.floor(at.x / CELL + EPS);
    const fk = Math.floor(at.y / CELL + EPS);
    const exactI = Math.abs(at.x / CELL - fi) <= 1e-6;
    const exactK = Math.abs(at.y / CELL - fk) <= 1e-6;
    for (const i of exactI ? [fi] : [fi, fi + 1]) {
      for (const k of exactK ? [fk] : [fk, fk + 1]) this.stamp(f, i, k);
    }
    this.placements.push(at);
  }
}

/** Pegadas por peça e giro (unidades do mesmo item dividem a linha). */
export class ShapeCache {
  private readonly cache = new Map<unknown, Footprint[]>();
  constructor(private readonly gap: number) {}

  get(piece: ShapePiece): Footprint[] {
    const key = piece.outline ?? `${piece.width}x${piece.height}`;
    let found = this.cache.get(key);
    if (!found) {
      // A caixa sem forma gira só de 90° (180° dá a mesma pegada)
      const turns: Turn[] = piece.outline ? [0, 1, 2, 3] : [0, 1];
      found = turns.map((t) => footprint(piece, t, this.gap));
      this.cache.set(key, found);
    }
    return found;
  }
}

/** Distribui as peças pela forma, em quantas folhas forem precisas. */
export function shapeLayout(
  pieces: ShapePiece[],
  area: ShapeArea,
): ShapePlacement[][] | null {
  const shapes = new ShapeCache(area.gap);
  const order = [...pieces].sort(
    (a, b) =>
      Math.max(b.width, b.height) - Math.max(a.width, a.height) ||
      b.width * b.height - a.width * a.height,
  );
  const bins: ShapeBin[] = [];
  for (const piece of order) {
    let placed = false;
    for (const bin of bins) {
      const found = bin.find(piece);
      if (found) {
        bin.place(piece, found);
        placed = true;
        break;
      }
    }
    if (placed) continue;
    const bin = new ShapeBin(area, shapes);
    const found = bin.find(piece);
    // Não coube nem na folha vazia (a folga da grade): fica com a caixa
    if (!found) return null;
    bin.place(piece, found);
    bins.push(bin);
  }
  return bins.map((b) => b.placements);
}
