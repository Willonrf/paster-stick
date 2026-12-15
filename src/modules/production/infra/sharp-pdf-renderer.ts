import sharp from "sharp";
import type { BatchPdfRenderer } from "../application/ports";
import { buildPdf } from "./pdf";

/** Decodifica cada PNG (reduzido ao que a folha usa em 300 dpi) e monta o PDF. */
export const sharpPdfRenderer: BatchPdfRenderer = {
  async render({ pages, images }) {
    const decoded = new Map(
      await Promise.all(
        [...images].map(async ([name, { png, maxPx }]) => {
          const { data, info } = await sharp(png)
            .resize({
              width: maxPx,
              height: maxPx,
              fit: "inside",
              withoutEnlargement: true,
            })
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          const pixels = info.width * info.height;
          const rgb = new Uint8Array(pixels * 3);
          const alpha = new Uint8Array(pixels);
          let opaque = true;
          for (let i = 0; i < pixels; i++) {
            rgb[i * 3] = data[i * 4];
            rgb[i * 3 + 1] = data[i * 4 + 1];
            rgb[i * 3 + 2] = data[i * 4 + 2];
            alpha[i] = data[i * 4 + 3];
            if (alpha[i] !== 255) opaque = false;
          }
          return [
            name,
            {
              width: info.width,
              height: info.height,
              rgb,
              alpha: opaque ? null : alpha,
            },
          ] as const;
        }),
      ),
    );
    return new Uint8Array(buildPdf(pages, decoded));
  },
};
