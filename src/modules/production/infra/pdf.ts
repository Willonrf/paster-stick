import { deflateSync } from "node:zlib";

/** Imagem já em pixels crus (RGB, 8 bits) e alfa opcional (1 canal). */
export interface PdfImage {
  width: number;
  height: number;
  rgb: Uint8Array;
  alpha: Uint8Array | null;
}

/**
 * Monta um PDF A4 (uma página por item de `pages`) com Helvetica e as
 * imagens como XObject comprimidos (alfa vira SMask). Sem biblioteca.
 */
export function buildPdf(
  pages: { content: string }[],
  images: Map<string, PdfImage>,
  size = { width: 595.276, height: 841.89 },
): Buffer {
  const objects: Buffer[] = [];
  const add = (body: Buffer | string) => {
    objects.push(typeof body === "string" ? Buffer.from(body, "latin1") : body);
    return objects.length;
  };
  const stream = (dict: string, data: Buffer) =>
    Buffer.concat([
      Buffer.from(`<< ${dict} /Length ${data.length} >>\nstream\n`, "latin1"),
      data,
      Buffer.from("\nendstream", "latin1"),
    ]);

  const catalog = add(""); // preenchido no fim
  const pagesRoot = add("");
  const font = add(
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
  );
  const xobjects: string[] = [];
  for (const [name, img] of images) {
    const smask = img.alpha
      ? add(
          stream(
            `/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceGray /BitsPerComponent 8 /Filter /FlateDecode`,
            deflateSync(img.alpha),
          ),
        )
      : null;
    const id = add(
      stream(
        `/Type /XObject /Subtype /Image /Width ${img.width} /Height ${img.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode${smask ? ` /SMask ${smask} 0 R` : ""}`,
        deflateSync(img.rgb),
      ),
    );
    xobjects.push(`/${name} ${id} 0 R`);
  }
  const resources = `<< /Font << /F1 ${font} 0 R >> /XObject << ${xobjects.join(" ")} >> >>`;
  const kids = pages.map((page) => {
    const content = add(
      stream(
        "/Filter /FlateDecode",
        deflateSync(Buffer.from(page.content, "latin1")),
      ),
    );
    return add(
      `<< /Type /Page /Parent ${pagesRoot} 0 R /MediaBox [0 0 ${size.width} ${size.height}] /Resources ${resources} /Contents ${content} 0 R >>`,
    );
  });
  objects[catalog - 1] = Buffer.from(
    `<< /Type /Catalog /Pages ${pagesRoot} 0 R >>`,
    "latin1",
  );
  objects[pagesRoot - 1] = Buffer.from(
    `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`,
    "latin1",
  );

  const parts: Buffer[] = [
    Buffer.from("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n", "latin1"),
  ];
  let offset = parts[0].length;
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    const chunk = Buffer.concat([
      Buffer.from(`${i + 1} 0 obj\n`, "latin1"),
      body,
      Buffer.from("\nendobj\n", "latin1"),
    ]);
    offsets.push(offset);
    offset += chunk.length;
    parts.push(chunk);
  });
  const xref = [
    "xref",
    `0 ${objects.length + 1}`,
    "0000000000 65535 f ",
    ...offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n `),
    "trailer",
    `<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>`,
    "startxref",
    String(offset),
    "%%EOF",
  ].join("\n");
  parts.push(Buffer.from(`${xref}\n`, "latin1"));
  return Buffer.concat(parts);
}
