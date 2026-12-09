import {
  BLEED_MM,
  FORMAT_LABELS,
  PRINT_DPI,
  masterArtwork,
  matchesFormat,
  type StickerFormat,
} from "@/shared/sticker-format";
import { framingProblem, type Framing } from "@/shared/framing";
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

const mmText = (mm: number) =>
  mm.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/**
 * Depois do upload, pelo conteúdo: o tipo real é o declarado e a arte cabe
 * no formato. Com enquadramento (editor, PNG e SVG), o recorte precisa
 * caber na imagem com 300 dpi no maior tamanho; sem ele (PDF, ou envio
 * antigo), o arquivo inteiro precisa estar na proporção da arte-mestre
 * (com a sangria, tolerância de 1%) e o PNG ter a resolução. PDF e SVG são
 * vetoriais. Devolve as dimensões do PNG.
 */
export function checkUploadedFile(input: {
  format: StickerFormat;
  declared: ArtworkKind;
  detected: ArtworkKind | null;
  size: number;
  /** Pixels (PNG), viewBox (SVG) ou pontos (PDF); null se não deu para ler. */
  dimensions: { width: number; height: number; alpha?: boolean } | null;
  framing?: Framing | null;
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
  if (input.format === "CONTORNO") {
    if (input.declared === "PDF") {
      throw new CurationError(
        "O corte em contorno segue a forma da arte: envie PNG com fundo transparente ou SVG.",
      );
    }
    if (
      input.declared === "PNG" &&
      input.dimensions &&
      !input.dimensions.alpha
    ) {
      throw new CurationError(
        "O corte em contorno precisa de fundo transparente: exporte o PNG com transparência (canal alfa).",
      );
    }
  }
  const { dimensions } = input;
  if (!dimensions) {
    throw new CurationError(
      input.declared === "PNG"
        ? "Não foi possível ler as dimensões do PNG."
        : `Não foi possível ler o tamanho da página do ${input.declared}. Exporte de novo ou envie em PNG.`,
    );
  }
  // Guardadas só no PNG (pixels); o viewBox do SVG é relido do arquivo
  const measured =
    input.declared === "PNG"
      ? { width: dimensions.width, height: dimensions.height }
      : { width: null, height: null };
  if (input.framing) {
    if (input.declared === "PDF") {
      throw new CurationError(
        "PDF não passa pelo editor: envie na proporção do formato ou exporte em PNG ou SVG.",
      );
    }
    const problem = framingProblem({
      format: input.format,
      kind: input.declared,
      size: dimensions,
      framing: input.framing,
    });
    if (problem) throw new CurationError(problem);
    return measured;
  }
  const master = masterArtwork(input.format);
  if (!matchesFormat(input.format, dimensions)) {
    throw new CurationError(
      `A arte não está na proporção do formato ${FORMAT_LABELS[input.format]}: ` +
        `ela precisa medir ${mmText(master.mm.width)} × ${mmText(master.mm.height)} mm ` +
        `(o adesivo de 12 cm com ${BLEED_MM} mm de sangria por lado), ` +
        `ex.: ${master.px.width} × ${master.px.height} px.`,
    );
  }
  if (input.declared !== "PNG") return measured;
  const { width, height } = dimensions;
  if (Math.max(width, height) < Math.max(master.px.width, master.px.height)) {
    throw new CurationError(
      `Resolução baixa: ${width} × ${height} px. Para imprimir 12 cm em ${PRINT_DPI} dpi com sangria, a arte precisa de ${master.px.width} × ${master.px.height} px.`,
    );
  }
  return { width, height };
}
