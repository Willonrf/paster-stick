import {
  FORMAT_LABELS,
  LARGEST_SIZE_MM,
  OUTLINE_MM,
  PRINT_DPI,
  RATIO_TOLERANCE,
  masterArtwork,
  type StickerFormat,
} from "./sticker-format";

/**
 * Enquadramento da arte (etapa 13): o artista guarda o original e escolhe,
 * no editor, o recorte que vira o adesivo. A imagem é girada primeiro
 * (sentido horário) e o recorte é medido na imagem já girada, em pixels
 * (PNG) ou em unidades do viewBox (SVG). O recorte inclui a sangria: é a
 * arte-mestre do formato.
 */
export const ROTATIONS = [0, 90, 180, 270] as const;
export type Rotation = (typeof ROTATIONS)[number];

export interface Framing {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: Rotation;
  /** Contorno (D1): borda branca entre a arte e o corte, em mm. */
  outlineMm?: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Tamanho da imagem depois de girar. */
export const rotatedSize = (size: Size, rotation: Rotation): Size =>
  rotation % 180 === 0 ? size : { width: size.height, height: size.width };

/**
 * Resolução que o recorte dá no maior tamanho (12 cm + sangria), em dpi.
 * Só faz sentido em imagem de pixels (PNG).
 */
export function effectiveDpi(format: StickerFormat, framing: Framing) {
  const { mm } = masterArtwork(format);
  return Math.floor(framing.width / (mm.width / 25.4));
}

/**
 * Maior recorte centralizado na proporção do formato: o ponto de partida
 * do editor e o enquadramento dos envios antigos (o arquivo inteiro).
 */
export function fullFraming(
  format: StickerFormat,
  size: Size,
  rotation: Rotation = 0,
): Framing {
  const image = rotatedSize(size, rotation);
  const { ratio } = masterArtwork(format);
  const width = Math.min(image.width, image.height * ratio);
  const height = width / ratio;
  return {
    x: (image.width - width) / 2,
    y: (image.height - height) / 2,
    width,
    height,
    rotation,
  };
}

/**
 * Confere o enquadramento: dentro da imagem, na proporção da arte-mestre
 * (tolerância de 1%) e, no PNG, com 300 dpi no maior tamanho. Devolve a
 * mensagem do problema ou null.
 */
export function framingProblem(input: {
  format: StickerFormat;
  kind: "PNG" | "SVG";
  size: Size;
  framing: Framing;
}): string | null {
  const { format, framing } = input;
  const values = [framing.x, framing.y, framing.width, framing.height];
  if (
    !values.every(Number.isFinite) ||
    framing.width <= 0 ||
    framing.height <= 0
  ) {
    return "Enquadramento inválido. Ajuste a arte de novo no editor.";
  }
  if (!ROTATIONS.includes(framing.rotation)) {
    return "Rotação inválida: use 0°, 90°, 180° ou 270°.";
  }
  if (
    framing.outlineMm !== undefined &&
    (format !== "CONTORNO" ||
      !(
        framing.outlineMm >= OUTLINE_MM.min &&
        framing.outlineMm <= OUTLINE_MM.max
      ))
  ) {
    return `A borda branca do contorno vai de ${OUTLINE_MM.min} a ${OUTLINE_MM.max} mm.`;
  }
  const image = rotatedSize(input.size, framing.rotation);
  // meio pixel de folga para o arredondamento do editor
  const slack = 0.5;
  if (
    framing.x < -slack ||
    framing.y < -slack ||
    framing.x + framing.width > image.width + slack ||
    framing.y + framing.height > image.height + slack
  ) {
    return "O enquadramento passa da borda da imagem: aproxime (zoom) ou mova a arte para dentro da moldura.";
  }
  const { ratio } = masterArtwork(format);
  if (Math.abs(framing.width / framing.height / ratio - 1) > RATIO_TOLERANCE) {
    return `O enquadramento não está na proporção do formato ${FORMAT_LABELS[format]}.`;
  }
  if (input.kind === "PNG") {
    const dpi = effectiveDpi(format, framing);
    if (dpi < PRINT_DPI) {
      const { px } = masterArtwork(format);
      return `Resolução baixa no recorte: ${dpi} dpi no adesivo de ${LARGEST_SIZE_MM / 10} cm. Afaste o zoom ou envie uma imagem maior (o recorte precisa de ${px.width} × ${px.height} px).`;
    }
  }
  return null;
}
