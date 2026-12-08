import { CurationError } from "./errors";

/** Formatos aceitos para a arte, com o tipo MIME declarado no envio. */
export const ARTWORK_KINDS = {
  PNG: { type: "image/png", extension: "png" },
  PDF: { type: "application/pdf", extension: "pdf" },
  SVG: { type: "image/svg+xml", extension: "svg" },
} as const;
export type ArtworkKind = keyof typeof ARTWORK_KINDS;

/** Até 50 MB por arquivo. */
export const ARTWORK_MAX_BYTES = 50 * 1024 * 1024;

/** Impressão: 300 dpi no maior tamanho oferecido (12 cm) com 2 mm de sangria. */
export const PRINT_DPI = 300;
export const LARGEST_SIZE_MM = 120;
export const BLEED_MM = 2;

/** Pixels para `mm` milímetros em 300 dpi, arredondado para cima. */
export const pixelsFor = (mm: number) => Math.ceil((mm / 25.4) * PRINT_DPI);

/** Lado maior mínimo de uma arte raster: 1465 px (12 cm + sangria). */
export const MIN_LONG_SIDE_PX = pixelsFor(LARGEST_SIZE_MM + 2 * BLEED_MM);

export const kindOfType = (contentType: string): ArtworkKind | null =>
  (Object.keys(ARTWORK_KINDS) as ArtworkKind[]).find(
    (kind) => ARTWORK_KINDS[kind].type === contentType,
  ) ?? null;

const megabytes = (bytes: number) =>
  `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

/** Antes do upload: tipo declarado aceito e tamanho dentro do limite. */
export function checkDeclaredFile(input: {
  contentType: string;
  size: number;
}): ArtworkKind {
  const kind = kindOfType(input.contentType);
  if (!kind) {
    throw new CurationError("Envie a arte em PNG, PDF ou SVG.");
  }
  if (!Number.isInteger(input.size) || input.size <= 0) {
    throw new CurationError("Arquivo vazio.");
  }
  if (input.size > ARTWORK_MAX_BYTES) {
    throw new CurationError(
      `Arquivo de ${megabytes(input.size)}: o limite é 50 MB.`,
    );
  }
  return kind;
}

/**
 * Depois do upload, pelo conteúdo: o tipo real é o declarado e, no PNG, o
 * lado maior tem a resolução mínima. PDF e SVG são vetoriais (a proporção
 * é conferida com o formato do produto).
 */
export function checkUploadedFile(input: {
  declared: ArtworkKind;
  detected: ArtworkKind | null;
  size: number;
  png?: { width: number; height: number } | null;
}): { width: number | null; height: number | null } {
  if (input.size > ARTWORK_MAX_BYTES) {
    throw new CurationError(
      `Arquivo de ${megabytes(input.size)}: o limite é 50 MB.`,
    );
  }
  if (input.detected !== input.declared) {
    throw new CurationError(
      input.detected
        ? `O arquivo é ${input.detected}, mas foi enviado como ${input.declared}. Confira a extensão.`
        : "O conteúdo do arquivo não é PNG, PDF nem SVG.",
    );
  }
  if (input.declared !== "PNG") return { width: null, height: null };
  if (!input.png) {
    throw new CurationError("Não foi possível ler as dimensões do PNG.");
  }
  const { width, height } = input.png;
  const longSide = Math.max(width, height);
  if (longSide < MIN_LONG_SIDE_PX) {
    throw new CurationError(
      `Resolução baixa: ${width} × ${height} px. Para imprimir 12 cm em ${PRINT_DPI} dpi com sangria, o lado maior precisa de ${MIN_LONG_SIDE_PX} px.`,
    );
  }
  return { width, height };
}
