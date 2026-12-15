import "server-only";
import {
  FORMAT_LABELS,
  OUTLINE_MM,
  masterArtwork,
  type StickerFormat,
} from "@/shared/sticker-format";

const mm = (value: number) =>
  value.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/** Dica do formato: arte-mestre com sangria e pixels mínimos do PNG. */
export const formatHint = (format: StickerFormat) => {
  if (format === "CONTORNO") {
    return `${FORMAT_LABELS[format]}: PNG com fundo transparente ou SVG. O corte segue a forma da arte com uma borda branca de ${OUTLINE_MM.min} a ${OUTLINE_MM.max} mm, e o lado maior do corte vira o tamanho do adesivo.`;
  }
  const master = masterArtwork(format);
  return `${FORMAT_LABELS[format]}: arte de ${mm(master.mm.width)} × ${mm(master.mm.height)} mm com a sangria (no PNG, o recorte precisa de ao menos ${master.px.width} × ${master.px.height} px).`;
};
