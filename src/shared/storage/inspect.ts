/** Tipo do arquivo pelo conteúdo (magic bytes), nunca pela extensão. */
export type FileKind = "PNG" | "PDF" | "SVG";

export const FILE_KIND_TYPES: Record<FileKind, string> = {
  PNG: "image/png",
  PDF: "application/pdf",
  SVG: "image/svg+xml",
};

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const startsWith = (bytes: Uint8Array, prefix: number[]) =>
  prefix.every((b, i) => bytes[i] === b);

/** Reconhece PNG, PDF e SVG pelos primeiros bytes (bastam ~1 KB). */
export function detectFileKind(head: Uint8Array): FileKind | null {
  if (startsWith(head, PNG_SIGNATURE)) return "PNG";
  // "%PDF-"
  if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "PDF";
  const text = new TextDecoder("utf-8", { fatal: false })
    .decode(head.slice(0, 4096))
    .replace(/^﻿/, "");
  // Prólogo XML, comentários e DOCTYPE podem vir antes do <svg
  const rest = text
    .replace(/^\s*<\?xml[^>]*\?>/, "")
    .replace(/^(\s*<!--[\s\S]*?-->|\s*<!DOCTYPE[^>]*>)*/i, "");
  return /^\s*<svg[\s>]/i.test(rest) ? "SVG" : null;
}

/**
 * Largura e altura do PNG (chunk IHDR, logo após a assinatura) e se ele tem
 * transparência: tipo de cor com alfa (4 ou 6) ou chunk tRNS antes da imagem.
 */
export function pngInfo(head: Uint8Array): {
  width: number;
  height: number;
  alpha: boolean;
} | null {
  if (head.length < 24 || !startsWith(head, PNG_SIGNATURE)) return null;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  // Comprimento (4) + "IHDR" (4) depois da assinatura (8)
  if (String.fromCharCode(...head.slice(12, 16)) !== "IHDR") return null;
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  const colorType = head[25];
  let alpha = colorType === 4 || colorType === 6;
  // Percorre os chunks até a imagem (IDAT) procurando o tRNS
  for (let at = 33; !alpha && at + 8 <= head.length;) {
    const length = view.getUint32(at);
    const type = String.fromCharCode(...head.slice(at + 4, at + 8));
    if (type === "IDAT" || type === "IEND") break;
    if (type === "tRNS") alpha = true;
    at += 12 + length;
  }
  return width > 0 && height > 0 ? { width, height, alpha } : null;
}

const number = String.raw`[-+]?(?:\d+\.?\d*|\.\d+)`;

/** Tamanho do desenho no SVG: viewBox ou, sem ele, width/height. */
export function svgSize(head: Uint8Array): {
  width: number;
  height: number;
} | null {
  const text = new TextDecoder().decode(head);
  const tag = /<svg\b[^>]*>/i.exec(text)?.[0];
  if (!tag) return null;
  const viewBox = new RegExp(
    `viewBox\\s*=\\s*["']\\s*${number}[\\s,]+${number}[\\s,]+(${number})[\\s,]+(${number})\\s*["']`,
    "i",
  ).exec(tag);
  const size = viewBox
    ? { width: Number(viewBox[1]), height: Number(viewBox[2]) }
    : {
        width: Number(
          new RegExp(`\\swidth\\s*=\\s*["'](${number})`, "i").exec(tag)?.[1],
        ),
        height: Number(
          new RegExp(`\\sheight\\s*=\\s*["'](${number})`, "i").exec(tag)?.[1],
        ),
      };
  return size.width > 0 && size.height > 0 ? size : null;
}

/**
 * Página do PDF: o primeiro /MediaBox [x0 y0 x1 y1] encontrado nos bytes
 * lidos (vem descomprimido no objeto da página nos PDFs de Illustrator,
 * Inkscape, Affinity etc.). Em pontos.
 */
export function pdfPageSize(bytes: Uint8Array): {
  width: number;
  height: number;
} | null {
  const text = new TextDecoder("latin1").decode(bytes);
  const box = new RegExp(
    `/MediaBox\\s*\\[\\s*(${number})\\s+(${number})\\s+(${number})\\s+(${number})\\s*\\]`,
  ).exec(text);
  if (!box) return null;
  const [x0, y0, x1, y1] = box.slice(1).map(Number);
  const size = { width: Math.abs(x1 - x0), height: Math.abs(y1 - y0) };
  return size.width > 0 && size.height > 0 ? size : null;
}
