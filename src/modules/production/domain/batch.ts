import { signedArea, type Point } from "@/shared/contour";
import {
  BLEED_MM,
  LARGEST_SIZE_MM,
  dimensionsMm,
  isStickerFormat,
  type StickerFormat,
} from "@/shared/sticker-format";
import { A4, registrationMarks } from "./calibration";
import { layoutSheets, type SheetArea } from "./nesting";
import { turnPoint, type Turn } from "./shape-nesting";
import { ProductionError, type Stage } from "./print-job";

/**
 * Lote de impressão (etapa 14): peças de um material, montadas em folhas A4
 * com as marcas de registro da ScanNCut. Medidas em mm, origem no canto
 * superior esquerdo da folha.
 */

export const BATCH_STATUSES = [
  "MONTADO",
  "IMPRESSO",
  "LAMINADO",
  "CORTADO",
  "CONFERIDO",
] as const;
export type BatchStatus = (typeof BATCH_STATUSES)[number];

export const BATCH_STATUS_LABELS: Record<BatchStatus, string> = {
  MONTADO: "Montado",
  IMPRESSO: "Impresso",
  LAMINADO: "Laminado",
  CORTADO: "Cortado",
  CONFERIDO: "Conferido",
};

/** Ação que leva o lote ao status (texto do botão). */
export const BATCH_ACTIONS: Record<Exclude<BatchStatus, "MONTADO">, string> = {
  IMPRESSO: "Marcar como impresso",
  LAMINADO: "Marcar como laminado",
  CORTADO: "Marcar como cortado",
  CONFERIDO: "Marcar como conferido",
};

/** Mover o lote move os itens dele para a etapa correspondente. */
export const JOB_STAGE_FOR: Record<Exclude<BatchStatus, "MONTADO">, Stage> = {
  IMPRESSO: "IMPRIMINDO",
  LAMINADO: "CORTE_E_ACABAMENTO",
  CORTADO: "CONFERENCIA",
  CONFERIDO: "CONCLUIDO",
};

export function nextBatchStatus(status: BatchStatus) {
  const i = BATCH_STATUSES.indexOf(status);
  return i < BATCH_STATUSES.length - 1
    ? (BATCH_STATUSES[i + 1] as Exclude<BatchStatus, "MONTADO">)
    : null;
}

/**
 * Área útil da A4: margens até a borda do papel e espaço entre as peças, em
 * mm. As marcas de registro ficam a 10 mm da borda (5 mm de marca), o
 * cabeçalho em cima e a régua embaixo, fora da área. Padrão: 174 × 260 mm,
 * onde cabem 6 adesivos de 8 cm (84 mm com a sangria). Definitivos até o
 * teste do equipamento (D7, etapa 12); a equipe ajusta no /adm/producao/folha.
 */
export interface SheetMargins {
  left: number;
  top: number;
  right: number;
  bottom: number;
  gap: number;
}

export const DEFAULT_SHEET_MARGINS: SheetMargins = {
  left: 18,
  top: 19,
  right: 18,
  bottom: 18,
  gap: 4,
};

/**
 * Limites: fora das marcas (15 mm), do cabeçalho (18 mm em cima) e da régua
 * (16 mm embaixo); até 40 mm, para caber o adesivo de 12 cm (124 mm).
 */
export const SHEET_LIMITS = {
  left: { min: 15, max: 40 },
  top: { min: 18, max: 40 },
  right: { min: 15, max: 40 },
  bottom: { min: 16, max: 40 },
  gap: { min: 2, max: 10 },
} as const;

export const SHEET_MARGIN_LABELS: Record<keyof SheetMargins, string> = {
  left: "Margem esquerda",
  top: "Margem de cima",
  right: "Margem direita",
  bottom: "Margem de baixo",
  gap: "Espaço entre os adesivos",
};

/** Confere as margens (passo de 0,5 mm, dentro dos limites). */
export function assertSheetMargins(margins: SheetMargins): void {
  for (const key of Object.keys(SHEET_LIMITS) as (keyof SheetMargins)[]) {
    const value = margins[key];
    const { min, max } = SHEET_LIMITS[key];
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      !Number.isInteger(value * 2) ||
      value < min ||
      value > max
    ) {
      throw new ProductionError(
        `${SHEET_MARGIN_LABELS[key]}: de ${min} a ${max} mm, em passos de 0,5 mm.`,
      );
    }
  }
}

export const SHEET = { ...A4, ...DEFAULT_SHEET_MARGINS } as const;

/** Quantos adesivos quadrados de 5, 8 e 12 cm cabem numa folha (tela das margens). */
export function sheetCapacity(margins: SheetMargins) {
  const area = sheetArea(margins);
  return [50, 80, 120].map((side) => {
    const size = side + 2 * BLEED_MM;
    const pieces = Array.from({ length: 60 }, (_, i) => ({
      id: String(i),
      width: size,
      height: size,
    }));
    return {
      sizeCm: side / 10,
      perSheet: layoutSheets(pieces, area)[0].placements.length,
    };
  });
}

export const sheetArea = (
  margins: SheetMargins = DEFAULT_SHEET_MARGINS,
): SheetArea => ({
  width: A4.width - margins.left - margins.right,
  height: A4.height - margins.top - margins.bottom,
  gap: margins.gap,
});

/** Contorno (D1) do arquivo de impressão, no tamanho de 12 cm, em mm. */
export interface ContourShape {
  widthMm: number;
  heightMm: number;
  /** Linha de corte, na origem do arquivo de impressão. */
  points: Point[];
}

/** "8x8" → 80 mm (lado maior). */
export function sizeMm(size: string): number | null {
  const match = /^(\d+)x\1$/.exec(size);
  return match ? Number(match[1]) * 10 : null;
}

/**
 * Medida da peça na folha (com a sangria). No contorno, o arquivo de
 * impressão (feito para 12 cm) é reduzido ao tamanho do item.
 */
export function pieceSize(
  item: { format: string; size: string },
  contour: Pick<ContourShape, "widthMm" | "heightMm"> | null,
): { width: number; height: number } | null {
  const long = sizeMm(item.size);
  if (!long || !isStickerFormat(item.format)) return null;
  if (item.format === "CONTORNO") {
    if (!contour) return null;
    const k = long / LARGEST_SIZE_MM;
    return { width: contour.widthMm * k, height: contour.heightMm * k };
  }
  const { width, height } = dimensionsMm(item.format, long);
  return { width: width + 2 * BLEED_MM, height: height + 2 * BLEED_MM };
}

/**
 * Linha de corte do contorno no tamanho do item (caixa da peça, sem girar)
 * e a área dela, para o encaixe pela forma e o aproveitamento.
 */
export function pieceOutline(
  item: { format: string; size: string },
  contour: ContourShape | null,
): { outline: Point[]; area: number } | null {
  const long = sizeMm(item.size);
  if (item.format !== "CONTORNO" || !contour || !long) return null;
  const k = long / LARGEST_SIZE_MM;
  const outline = contour.points.map((p) => ({ x: p.x * k, y: p.y * k }));
  return { outline, area: Math.abs(signedArea(outline)) };
}

/** Peça posta na folha (posição absoluta na A4). */
export interface BatchPlacement {
  jobId: string;
  /** Unidade do item (1…quantidade). */
  unit: number;
  x: number;
  y: number;
  width: number;
  height: number;
  /** Girada 90° no sentido horário. */
  rotated: boolean;
  /** Mais meia volta (encaixe pela forma; ausente nos lotes antigos). */
  flipped?: boolean;
}

export interface BatchSheet {
  placements: BatchPlacement[];
}

/** Como cortar cada item: formato e, no contorno, a linha de corte. */
export interface CutShape {
  format: StickerFormat;
  contour: ContourShape | null;
}

const n = (v: number) => Number(v.toFixed(3));

/** Giro da peça na folha, em quartos de volta no sentido horário. */
export const placementTurn = (p: BatchPlacement): Turn =>
  (((p.rotated ? 1 : 0) + (p.flipped ? 2 : 0)) % 4) as Turn;

/** Medidas da peça antes de girar. */
export const unturnedSize = (p: BatchPlacement) =>
  p.rotated
    ? { width: p.height, height: p.width }
    : { width: p.width, height: p.height };

/** Leva um ponto da peça (sem girar) para a folha, girando se preciso. */
export function toSheet(p: BatchPlacement, x: number, y: number): Point {
  const { width, height } = unturnedSize(p);
  const q = turnPoint({ x, y }, width, height, placementTurn(p));
  return { x: p.x + q.x, y: p.y + q.y };
}

/** Linha de corte do contorno na folha (null fora do contorno). */
export function placedContour(p: BatchPlacement, shape: CutShape) {
  if (shape.format !== "CONTORNO" || !shape.contour) return null;
  const k = unturnedSize(p).width / shape.contour.widthMm;
  return shape.contour.points.map((q) => toSheet(p, q.x * k, q.y * k));
}

/** Caminho SVG (em mm) de uma linha fechada. */
export const closedPath = (pts: Point[]) =>
  `M${pts.map((q) => `${n(q.x)} ${n(q.y)}`).join("L")}Z`;

/** Linha de corte de uma peça na folha (SVG, em mm). */
export function cutOutline(p: BatchPlacement, shape: CutShape): string {
  const { width: w0, height: h0 } = unturnedSize(p);
  const contour = placedContour(p, shape);
  if (contour) return `<path d="${closedPath(contour)}"/>`;
  const b = BLEED_MM;
  if (shape.format === "REDONDO") {
    const r = Math.min(w0, h0) / 2 - b;
    return `<circle cx="${n(p.x + p.width / 2)}" cy="${n(p.y + p.height / 2)}" r="${n(r)}"/>`;
  }
  return `<rect x="${n(p.x + b)}" y="${n(p.y + b)}" width="${n(p.width - 2 * b)}" height="${n(p.height - 2 * b)}"/>`;
}

/** Desenho do contorno de cada peça da folha (prévia), null fora dele. */
export const sheetOutlines = (
  sheet: BatchSheet,
  shapes: (jobId: string) => CutShape | null,
) =>
  sheet.placements.map((p) => {
    const shape = shapes(p.jobId);
    const pts = shape && placedContour(p, shape);
    return pts ? closedPath(pts) : null;
  });

/** Arquivo de corte da folha: marcas de registro e linhas de corte, em mm. */
export function sheetCutSvg(
  sheet: BatchSheet,
  shapes: (jobId: string) => CutShape,
): string {
  const cuts = sheet.placements.map((p) => cutOutline(p, shapes(p.jobId)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET.width}mm" height="${SHEET.height}mm" viewBox="0 0 ${SHEET.width} ${SHEET.height}"><g fill="none" stroke="#000" stroke-width="0.3">${registrationMarks()}${cuts.join("")}</g></svg>`;
}

/** Peças por item no lote: uma por unidade, com id "<item>:<unidade>". */
export const pieceId = (jobId: string, unit: number) => `${jobId}:${unit}`;
export function parsePieceId(id: string) {
  const at = id.lastIndexOf(":");
  return { jobId: id.slice(0, at), unit: Number(id.slice(at + 1)) };
}

/** Texto do cabeçalho da folha. */
export const sheetHeader = (
  batchNumber: number,
  material: string,
  index: number,
  total: number,
) => `Lote #${batchNumber} · ${material} · folha ${index}/${total}`;

/** Lote gravado. */
export interface PrintBatch {
  id: string;
  number: number;
  material: string;
  status: BatchStatus;
  sheets: BatchSheet[];
  /** Margens da folha na montagem (lotes antigos: as do padrão). */
  margins: SheetMargins;
  /** PDF de impressão (uma página por folha), gerado no worker. */
  pdfKey: string | null;
  /** Arquivo de corte de cada folha, na ordem. */
  cutKeys: string[];
  filesAt: Date | null;
  createdBy: string;
  createdAt: Date;
  version: number;
}

/**
 * Lê o arquivo de corte do contorno (gerado pela curadoria: SVG em mm, um
 * `<path>` fechado na origem do arquivo de impressão).
 */
export function parseCutSvg(svg: string): ContourShape | null {
  const width = /width="([\d.]+)mm"/.exec(svg);
  const height = /height="([\d.]+)mm"/.exec(svg);
  const path = /<path d="M([^"]+?)Z"/.exec(svg);
  if (!width || !height || !path) return null;
  const points = path[1].split("L").map((pair) => {
    const [x, y] = pair.trim().split(/\s+/).map(Number);
    return { x, y };
  });
  if (
    points.length < 3 ||
    points.some((p) => !isFinite(p.x) || !isFinite(p.y))
  ) {
    return null;
  }
  return { widthMm: Number(width[1]), heightMm: Number(height[1]), points };
}

/** Por que o item não pode entrar num lote (null = pode). */
export type PrintBlocker =
  "SEM_ARQUIVO" | "ARQUIVO_PDF" | "SEM_CORTE" | "FORMATO";

export const PRINT_BLOCKER_LABELS: Record<PrintBlocker, string> = {
  SEM_ARQUIVO: "Sem arquivo de impressão: envie a arte do produto no catálogo",
  ARQUIVO_PDF: "Arte em PDF: imprima à parte",
  SEM_CORTE: "Contorno sem arquivo de corte",
  FORMATO: "Formato ou tamanho desconhecido",
};

/**
 * Configuração da impressora e da ScanNCut por mídia (ficha do lote).
 * Provisória até o teste do equipamento (etapa 12).
 */
export const MEDIA_SETTINGS: Record<
  string,
  { printer: string; cutter: string; lamination: string }
> = {
  VINIL_FOSCO: {
    printer: "Papel fotográfico fosco, qualidade alta (a confirmar)",
    cutter: "Lâmina 4, pressão 0, velocidade 2 (a confirmar)",
    lamination: "BOPP fosco",
  },
  VINIL_BRILHO: {
    printer: "Papel fotográfico brilhante, qualidade alta (a confirmar)",
    cutter: "Lâmina 4, pressão 0, velocidade 2 (a confirmar)",
    lamination: "BOPP brilho",
  },
  HOLOGRAFICO: {
    printer: "Papel fotográfico brilhante, qualidade alta (a confirmar)",
    cutter: "Lâmina 5, pressão 1, velocidade 1 (a confirmar)",
    lamination: "BOPP brilho",
  },
};

/** Formato gravado no item (snapshot); desconhecido vale como quadrado. */
export const asStickerFormat = (format: string): StickerFormat =>
  isStickerFormat(format) ? format : "QUADRADO";
