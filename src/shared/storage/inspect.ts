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

/** Largura e altura do PNG (chunk IHDR, logo após a assinatura). */
export function pngInfo(head: Uint8Array): {
  width: number;
  height: number;
} | null {
  if (head.length < 24 || !startsWith(head, PNG_SIGNATURE)) return null;
  const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
  // Comprimento (4) + "IHDR" (4) depois da assinatura (8)
  if (String.fromCharCode(...head.slice(12, 16)) !== "IHDR") return null;
  const width = view.getUint32(16);
  const height = view.getUint32(20);
  return width > 0 && height > 0 ? { width, height } : null;
}
