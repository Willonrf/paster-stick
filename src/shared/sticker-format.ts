/**
 * Formatos do adesivo (N6). O tamanho do catálogo (5, 8 ou 12 cm) é o lado
 * maior; o formato define o outro lado e a proporção que a arte respeita.
 */
export const FORMATS = [
  "QUADRADO",
  "RETANGULAR_RETRATO",
  "RETANGULAR_PAISAGEM",
  "REDONDO",
  "CONTORNO",
] as const;
export type StickerFormat = (typeof FORMATS)[number];

export const FORMAT_LABELS: Record<StickerFormat, string> = {
  QUADRADO: "Quadrado",
  RETANGULAR_RETRATO: "Retangular (retrato)",
  RETANGULAR_PAISAGEM: "Retangular (paisagem)",
  REDONDO: "Redondo",
  CONTORNO: "Contorno (corte na forma da arte)",
};

export const isStickerFormat = (value: unknown): value is StickerFormat =>
  FORMATS.includes(value as StickerFormat);

/** Proporção largura : altura do formato (3:4 no retrato, 4:3 na paisagem). */
const RATIO: Record<StickerFormat, [number, number]> = {
  QUADRADO: [1, 1],
  RETANGULAR_RETRATO: [3, 4],
  RETANGULAR_PAISAGEM: [4, 3],
  REDONDO: [1, 1],
  // A moldura do editor é quadrada; o corte segue a arte dentro dela
  CONTORNO: [1, 1],
};

/** Medidas reais em milímetros para o lado maior `longSideMm`. */
export function dimensionsMm(format: StickerFormat, longSideMm: number) {
  const [w, h] = RATIO[format];
  const unit = longSideMm / Math.max(w, h);
  return { width: w * unit, height: h * unit };
}

const cm = (mm: number) =>
  (mm / 10).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** "8 × 8 cm", "6 × 8 cm", "8 × 6 cm" ou "⌀ 8 cm". */
export function dimensionsLabel(format: StickerFormat, longSideMm: number) {
  if (format === "REDONDO") return `⌀ ${cm(longSideMm)} cm`;
  // O tamanho é o lado maior da caixa do contorno (D1)
  if (format === "CONTORNO") return `${cm(longSideMm)} cm no lado maior`;
  const { width, height } = dimensionsMm(format, longSideMm);
  return `${cm(width)} × ${cm(height)} cm`;
}

/** Borda branca do contorno (D1): limites ajustáveis no editor, em mm. */
export const OUTLINE_MM = { min: 2, max: 3, default: 2.5 } as const;

/** Sangria por lado da arte (corte sem filete branco). */
export const BLEED_MM = 2;
/**
 * Margem de segurança dentro da linha de corte: texto e detalhes
 * importantes ficam dentro dela. Provisória até o teste do equipamento
 * (etapa 12) medir o desvio do corte.
 */
export const SAFETY_MM = 3;
/** Resolução de impressão. */
export const PRINT_DPI = 300;
/** Maior tamanho oferecido: a arte-mestre é feita para ele. */
export const LARGEST_SIZE_MM = 120;
/** Diferença aceita entre a proporção da arte e a do formato. */
export const RATIO_TOLERANCE = 0.01;

/** Pixels para `mm` milímetros em 300 dpi, arredondado para cima. */
export const pixelsFor = (mm: number) => Math.ceil((mm / 25.4) * PRINT_DPI);

/**
 * Arte-mestre do formato: o maior tamanho mais a sangria, com a resolução
 * mínima em pixels (ex.: 1465 × 1465 no quadrado, 1111 × 1465 no retrato).
 */
export function masterArtwork(format: StickerFormat) {
  const { width, height } = dimensionsMm(format, LARGEST_SIZE_MM);
  const mm = { width: width + 2 * BLEED_MM, height: height + 2 * BLEED_MM };
  return {
    mm,
    px: { width: pixelsFor(mm.width), height: pixelsFor(mm.height) },
    ratio: mm.width / mm.height,
  };
}

/** A proporção largura/altura bate com a da arte-mestre (tolerância de 1%)? */
export function matchesFormat(
  format: StickerFormat,
  size: { width: number; height: number },
) {
  const expected = masterArtwork(format).ratio;
  return Math.abs(size.width / size.height / expected - 1) <= RATIO_TOLERANCE;
}
