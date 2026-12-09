const text = (s: string) => new TextEncoder().encode(s);

/** PNG mínimo com IHDR de largura × altura (sem os dados da imagem). */
export function pngHeader(width: number, height: number, totalBytes = 33) {
  const bytes = new Uint8Array(Math.max(33, totalBytes));
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(8, 13);
  bytes.set(text("IHDR"), 12);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
}

export const svgFile = (attrs = 'viewBox="0 0 100 100"') =>
  text(
    `<?xml version="1.0"?>\n<svg xmlns="http://www.w3.org/2000/svg" ${attrs}></svg>`,
  );

export const pdfFile = (mediaBox = "[0 0 351.5 351.5]") =>
  text(
    `%PDF-1.7\n%âãÏÓ\n1 0 obj\n<< /Type /Page /MediaBox ${mediaBox} >>\nendobj\n`,
  );

/** PNG de verdade (decodificável), para o que passa pelo sharp no worker. */
export async function realPng(width: number, height: number) {
  const { default: sharp } = await import("sharp");
  return new Uint8Array(
    await sharp({
      create: { width, height, channels: 3, background: "#6D28D9" },
    })
      .png()
      .toBuffer(),
  );
}
