import { bounds, pathData, type Point } from "@/shared/contour";
import {
  BLEED_MM,
  LARGEST_SIZE_MM,
  PRINT_DPI,
  masterArtwork,
  type StickerFormat,
} from "@/shared/sticker-format";

/**
 * Arquivos gerados a partir do envio (etapa 13): o de impressão (o recorte
 * em 300 dpi no maior tamanho, com a sangria, PNG sem perdas, privado) e a
 * imagem de vitrine (WebP com a linha de corte e a marca d'água, D5).
 */

/** Lado maior da imagem de vitrine, em pixels. */
export const SHOWCASE_LONG_SIDE = 1200;
export const WATERMARK_TEXT = "@pasterstick";

/** Pixels do arquivo de impressão: a arte-mestre do formato em 300 dpi. */
export const printPixels = (format: StickerFormat) => masterArtwork(format).px;

/** Pixels da imagem de vitrine, na proporção da arte-mestre. */
export function showcasePixels(format: StickerFormat) {
  const { ratio } = masterArtwork(format);
  return ratio >= 1
    ? {
        width: SHOWCASE_LONG_SIDE,
        height: Math.round(SHOWCASE_LONG_SIDE / ratio),
      }
    : {
        width: Math.round(SHOWCASE_LONG_SIDE * ratio),
        height: SHOWCASE_LONG_SIDE,
      };
}

/** Chaves no storage, uma pasta por envio (reprocessar sobrescreve). */
export const derivativeKeys = (submissionId: string) => ({
  print: `derivados/${submissionId}/impressao.png`,
  showcase: `derivados/${submissionId}/vitrine.webp`,
  cut: `derivados/${submissionId}/corte.svg`,
});

const n = (value: number) => Number(value.toFixed(2));

/**
 * Linha de corte sobre a imagem de vitrine (`width` × `height` px, com a
 * sangria): tracejado branco sobre um traço escuro, visível em qualquer arte.
 */
export function cutLineSvg(
  format: StickerFormat,
  width: number,
  height: number,
) {
  const { mm } = masterArtwork(format);
  const bleed = (BLEED_MM / mm.width) * width;
  const w = width - 2 * bleed;
  const h = height - 2 * bleed;
  const shape =
    format === "REDONDO"
      ? `<ellipse cx="${n(width / 2)}" cy="${n(height / 2)}" rx="${n(w / 2)}" ry="${n(h / 2)}"`
      : `<rect x="${n(bleed)}" y="${n(bleed)}" width="${n(w)}" height="${n(h)}" rx="${n(bleed / 2)}"`;
  const stroke = Math.max(2, Math.round(width / 400));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${shape} fill="none" stroke="rgb(30,27,46)" stroke-opacity="0.45" stroke-width="${stroke * 2}"/>${shape} fill="none" stroke="#fff" stroke-width="${stroke}" stroke-dasharray="${stroke * 6} ${stroke * 4}"/></svg>`;
}

/**
 * Marca d'água (D5): "@pasterstick" em diagonal ascendente, repetido sobre
 * toda a imagem em baixa opacidade, para não atrapalhar a arte.
 */
export function watermarkSvg(width: number, height: number) {
  const fontSize = Math.max(16, Math.round(Math.min(width, height) / 18));
  const stepX = fontSize * 9;
  const stepY = fontSize * 4.5;
  // A grade gira em volta do centro: cobre a diagonal com folga
  const reach = Math.hypot(width, height);
  const lines: string[] = [];
  let row = 0;
  for (let y = -reach / 2; y < reach / 2; y += stepY, row++) {
    const shift = (row % 2) * (stepX / 2);
    for (let x = -reach / 2 - shift; x < reach / 2; x += stepX) {
      lines.push(`<text x="${n(x)}" y="${n(y)}">${WATERMARK_TEXT}</text>`);
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g transform="translate(${n(width / 2)} ${n(height / 2)}) rotate(-30)" font-family="sans-serif" font-weight="700" font-size="${fontSize}" fill="#fff" fill-opacity="0.22" stroke="rgb(30,27,46)" stroke-opacity="0.12" stroke-width="${n(fontSize / 24)}">${lines.join("")}</g></svg>`;
}

/** Pixels por milímetro em 300 dpi. */
export const PX_PER_MM = PRINT_DPI / 25.4;

/**
 * Contorno (D1): onde a arte vai no arquivo de impressão. O lado maior da
 * caixa do corte vira o maior tamanho (12 cm) e a folha ganha a sangria em
 * volta. `contour` vem em pixels da moldura; `scale` leva a moldura para o
 * arquivo de impressão, e `offset` é onde fica o canto da moldura nele.
 */
export function contourLayout(contour: Point[]) {
  const box = bounds(contour);
  const target = LARGEST_SIZE_MM * PX_PER_MM;
  const scale = target / Math.max(box.width, box.height);
  const bleed = BLEED_MM * PX_PER_MM;
  const width = Math.round(box.width * scale + 2 * bleed);
  const height = Math.round(box.height * scale + 2 * bleed);
  const offset = { x: bleed - box.x * scale, y: bleed - box.y * scale };
  const toPrint = (p: Point) => ({
    x: p.x * scale + offset.x,
    y: p.y * scale + offset.y,
  });
  return { scale, offset, width, height, polygon: contour.map(toPrint) };
}

/** Arquivo de corte: o contorno em mm, com a mesma origem e tamanho do PNG. */
export function cutFileSvg(polygon: Point[], width: number, height: number) {
  const mm = (v: number) => v / PX_PER_MM;
  const path = pathData(
    polygon.map((p) => ({ x: mm(p.x), y: mm(p.y) })),
    3,
  );
  const w = Number(mm(width).toFixed(3));
  const h = Number(mm(height).toFixed(3));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}mm" height="${h}mm" viewBox="0 0 ${w} ${h}"><path d="${path}" fill="none" stroke="#000" stroke-width="0.25"/></svg>`;
}

/** Vitrine do contorno: o adesivo branco e a linha de corte, em pixels. */
export function contourStickerSvg(
  polygon: Point[],
  width: number,
  height: number,
  layer: "sticker" | "cut",
) {
  const d = pathData(polygon);
  const stroke = Math.max(2, Math.round(width / 400));
  const body =
    layer === "sticker"
      ? `<path d="${d}" fill="#fff"/>`
      : `<path d="${d}" fill="none" stroke="rgb(30,27,46)" stroke-opacity="0.45" stroke-width="${stroke * 2}"/><path d="${d}" fill="none" stroke="#fff" stroke-width="${stroke}" stroke-dasharray="${stroke * 6} ${stroke * 4}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`;
}

/** Endereço público da imagem de vitrine da arte (rota do site). */
export const showcasePath = (artworkId: string) =>
  `/imagens/artes/${artworkId}`;
