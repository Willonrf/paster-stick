/**
 * Corte em contorno (D1): a linha de corte segue a forma da arte, a uma
 * distância fixa (a borda branca). TypeScript puro, usado no worker (arquivo
 * de corte) e no navegador (prévia do editor).
 *
 * 1. máscara do alfa (pixel opaco = arte);
 * 2. borda: dilatação pela distância euclidiana exata, com um fechamento que
 *    tapa frestas estreitas (o cortador não entra nelas);
 * 3. contorno externo seguindo as bordas dos pixels (buracos ignorados);
 * 4. simplificação de Douglas-Peucker, conferida para não se cruzar.
 */

export interface Point {
  x: number;
  y: number;
}

/** Máscara binária: 1 = arte. */
export interface Mask {
  width: number;
  height: number;
  data: Uint8Array;
}

/** Pixels com alfa acima do limiar viram arte. */
export function alphaMask(
  pixels: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  channels = 4,
  threshold = 128,
): Mask {
  const data = new Uint8Array(width * height);
  for (let i = 0; i < data.length; i++) {
    data[i] = pixels[i * channels + channels - 1] >= threshold ? 1 : 0;
  }
  return { width, height, data };
}

const INF = 1e20;

/** Transformada de distância 1D (Felzenszwalb e Huttenlocher), ao quadrado. */
function edt1d(
  f: Float64Array,
  n: number,
  d: Float64Array,
  v: Int32Array,
  z: Float64Array,
) {
  let k = 0;
  v[0] = 0;
  z[0] = -INF;
  z[1] = INF;
  for (let q = 1; q < n; q++) {
    let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = INF;
  }
  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
  }
}

/** Distância ao quadrado de cada pixel até o pixel com `value` mais próximo. */
function squaredDistance(mask: Mask, value: 0 | 1): Float64Array {
  const { width: w, height: h, data } = mask;
  const grid = new Float64Array(w * h);
  for (let i = 0; i < grid.length; i++) grid[i] = data[i] === value ? 0 : INF;
  const n = Math.max(w, h);
  const f = new Float64Array(n);
  const d = new Float64Array(n);
  const v = new Int32Array(n);
  const z = new Float64Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = grid[y * w + x];
    edt1d(f, h, d, v, z);
    for (let y = 0; y < h; y++) grid[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = grid[y * w + x];
    edt1d(f, w, d, v, z);
    for (let x = 0; x < w; x++) grid[y * w + x] = d[x];
  }
  return grid;
}

/** Máscara com `pad` pixels vazios em volta (espaço para a borda crescer). */
export function padMask(mask: Mask, pad: number): Mask {
  const width = mask.width + 2 * pad;
  const height = mask.height + 2 * pad;
  const data = new Uint8Array(width * height);
  for (let y = 0; y < mask.height; y++) {
    data.set(
      mask.data.subarray(y * mask.width, (y + 1) * mask.width),
      (y + pad) * width + pad,
    );
  }
  return { width, height, data };
}

/** Cresce a arte `radius` pixels (disco euclidiano). */
export function dilate(mask: Mask, radius: number): Mask {
  const dist = squaredDistance(mask, 1);
  const r2 = radius * radius;
  const data = new Uint8Array(dist.length);
  for (let i = 0; i < dist.length; i++) data[i] = dist[i] <= r2 ? 1 : 0;
  return { width: mask.width, height: mask.height, data };
}

/** Encolhe a arte `radius` pixels (a borda da imagem conta como vazio). */
export function erode(mask: Mask, radius: number): Mask {
  const dist = squaredDistance(mask, 0);
  const r2 = radius * radius;
  const data = new Uint8Array(dist.length);
  const { width: w, height: h } = mask;
  for (let i = 0; i < dist.length; i++) {
    const x = i % w;
    const y = (i - x) / w;
    const edge = Math.min(x + 1, y + 1, w - x, h - y);
    data[i] = mask.data[i] && dist[i] > r2 && edge * edge > r2 ? 1 : 0;
  }
  return { width: w, height: h, data };
}

/** Área com sinal (positiva no sentido horário da tela, y para baixo). */
export function signedArea(points: Point[]) {
  let sum = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/**
 * Contornos da máscara pelas bordas dos pixels: a arte fica à direita de
 * quem percorre (contornos externos com área positiva, buracos negativa).
 * Pixels que se tocam só na diagonal contam como ligados.
 */
export function traceBoundaries(mask: Mask): Point[][] {
  const { width: w, height: h, data } = mask;
  const at = (x: number, y: number) =>
    x >= 0 && y >= 0 && x < w && y < h ? data[y * w + x] : 0;
  const W = w + 1;
  const out = new Map<number, number[]>(); // canto → cantos de destino
  const add = (x0: number, y0: number, x1: number, y1: number) => {
    const from = y0 * W + x0;
    const list = out.get(from);
    if (list) list.push(y1 * W + x1);
    else out.set(from, [y1 * W + x1]);
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!at(x, y)) continue;
      if (!at(x, y - 1)) add(x, y, x + 1, y);
      if (!at(x + 1, y)) add(x + 1, y, x + 1, y + 1);
      if (!at(x, y + 1)) add(x + 1, y + 1, x, y + 1);
      if (!at(x - 1, y)) add(x, y + 1, x, y);
    }
  }
  const loops: Point[][] = [];
  for (const [start, targets] of out) {
    while (targets.length > 0) {
      const loop: Point[] = [];
      let prev = start;
      let current = targets.pop()!;
      loop.push({ x: start % W, y: Math.floor(start / W) });
      while (current !== start) {
        const cx = current % W;
        const cy = Math.floor(current / W);
        loop.push({ x: cx, y: cy });
        const next = out.get(current)!;
        let pick = next.length - 1;
        if (next.length > 1) {
          // Canto em sela: vira para o lado que mantém a arte ligada
          const dx = cx - (prev % W);
          const dy = cy - Math.floor(prev / W);
          pick = next.findIndex((t) => {
            const ex = (t % W) - cx;
            const ey = Math.floor(t / W) - cy;
            return dx * ey - dy * ex < 0;
          });
          if (pick < 0) pick = next.length - 1;
        }
        prev = current;
        current = next.splice(pick, 1)[0];
      }
      loops.push(withoutCollinear(loop));
    }
  }
  return loops;
}

/** Tira os pontos no meio de trechos retos. */
function withoutCollinear(points: Point[]): Point[] {
  const kept = points.filter((p, i) => {
    const a = points[(i - 1 + points.length) % points.length];
    const b = points[(i + 1) % points.length];
    return (p.x - a.x) * (b.y - p.y) !== (p.y - a.y) * (b.x - p.x);
  });
  return kept.length >= 3 ? kept : points;
}

function distanceToSegment(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  const t =
    len2 === 0
      ? 0
      : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function douglasPeucker(points: Point[], epsilon: number): Point[] {
  if (points.length < 3) return points;
  const first = points[0];
  const last = points[points.length - 1];
  let index = 0;
  let max = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = distanceToSegment(points[i], first, last);
    if (d > max) {
      max = d;
      index = i;
    }
  }
  if (max <= epsilon) return [first, last];
  const left = douglasPeucker(points.slice(0, index + 1), epsilon);
  const right = douglasPeucker(points.slice(index), epsilon);
  return [...left.slice(0, -1), ...right];
}

/** Douglas-Peucker num polígono fechado (corta no ponto mais distante). */
export function simplifyClosed(points: Point[], epsilon: number): Point[] {
  if (points.length <= 4 || epsilon <= 0) return points;
  let far = 0;
  let max = -1;
  for (let i = 1; i < points.length; i++) {
    const d = Math.hypot(points[i].x - points[0].x, points[i].y - points[0].y);
    if (d > max) {
      max = d;
      far = i;
    }
  }
  const a = douglasPeucker(points.slice(0, far + 1), epsilon);
  const b = douglasPeucker([...points.slice(far), points[0]], epsilon);
  const result = [...a.slice(0, -1), ...b.slice(0, -1)];
  return result.length >= 3 ? result : points;
}

const orient = (a: Point, b: Point, c: Point) =>
  Math.sign((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x));

function segmentsCross(a: Point, b: Point, c: Point, d: Point) {
  const o1 = orient(a, b, c);
  const o2 = orient(a, b, d);
  const o3 = orient(c, d, a);
  const o4 = orient(c, d, b);
  if (o1 !== o2 && o3 !== o4) return true;
  const on = (p: Point, q: Point, r: Point) =>
    Math.min(p.x, r.x) <= q.x &&
    q.x <= Math.max(p.x, r.x) &&
    Math.min(p.y, r.y) <= q.y &&
    q.y <= Math.max(p.y, r.y);
  return (
    (o1 === 0 && on(a, c, b)) ||
    (o2 === 0 && on(a, d, b)) ||
    (o3 === 0 && on(c, a, d)) ||
    (o4 === 0 && on(c, b, d))
  );
}

/** Polígono simples: nenhum lado cruza ou toca outro que não seja vizinho. */
export function isSimplePolygon(points: Point[]) {
  const n = points.length;
  if (n < 3) return false;
  for (let i = 0; i < n; i++) {
    const a = points[i];
    const b = points[(i + 1) % n];
    for (let j = i + 1; j < n; j++) {
      if (j === i || (j + 1) % n === i || j === (i + 1) % n) continue;
      if (segmentsCross(a, b, points[j], points[(j + 1) % n])) return false;
    }
  }
  return true;
}

/** Fecho convexo (cadeia monótona), no sentido horário da tela. */
export function convexHull(points: Point[]): Point[] {
  const pts = [...points].sort((p, q) => p.x - q.x || p.y - q.y);
  if (pts.length < 3) return pts;
  const cross = (o: Point, a: Point, b: Point) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Point[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }
  const upper: Point[] = [];
  for (const p of pts.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }
  const hull = [...lower.slice(0, -1), ...upper.slice(0, -1)];
  return signedArea(hull) < 0 ? hull.reverse() : hull;
}

/** Ponto dentro do polígono (regra par-ímpar). */
export function pointInPolygon(p: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (
      a.y > p.y !== b.y > p.y &&
      p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

export interface Contour {
  /** Linha de corte, em pixels da máscara original (pode sair dela). */
  polygon: Point[];
  /** Partes separadas da arte depois da borda (1 = uma peça só). */
  parts: number;
}

/**
 * Linha de corte em volta da arte, a `offset` pixels dela. Frestas mais
 * estreitas que `2 × bridge` são tapadas. Se a arte continua em partes
 * separadas, o corte é o fecho convexo de todas (uma peça só). Null sem arte.
 */
export function traceContour(
  mask: Mask,
  options: { offset: number; bridge?: number; epsilon?: number },
): Contour | null {
  const bridge = options.bridge ?? 0;
  const pad = Math.ceil(options.offset + bridge) + 2;
  let grown = dilate(padMask(mask, pad), options.offset + bridge);
  if (bridge > 0) grown = erode(grown, bridge);
  const outer = traceBoundaries(grown).filter((loop) => signedArea(loop) > 0);
  if (outer.length === 0) return null;
  const shift = (loop: Point[]) =>
    loop.map((p) => ({ x: p.x - pad, y: p.y - pad }));
  if (outer.length > 1) {
    return { polygon: shift(convexHull(outer.flat())), parts: outer.length };
  }
  let epsilon = options.epsilon ?? 1;
  for (;;) {
    const simple = simplifyClosed(outer[0], epsilon);
    if (isSimplePolygon(simple)) return { polygon: shift(simple), parts: 1 };
    if (epsilon < 0.25) break;
    epsilon /= 2;
  }
  // Sela que se toca mesmo sem simplificar: o fecho convexo é sempre simples
  return { polygon: shift(convexHull(outer[0])), parts: 1 };
}

/** Caixa do polígono. */
export function bounds(points: Point[]) {
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  return {
    x: minX,
    y: minY,
    width: Math.max(...xs) - minX,
    height: Math.max(...ys) - minY,
  };
}

/** Caminho SVG fechado ("M x y L … Z"), com `digits` casas. */
export function pathData(points: Point[], digits = 2) {
  const f = (v: number) => Number(v.toFixed(digits));
  return `M${points.map((p) => `${f(p.x)} ${f(p.y)}`).join("L")}Z`;
}
