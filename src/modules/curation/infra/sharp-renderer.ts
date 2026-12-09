import sharp from "sharp";
import { fullFraming, rotatedSize } from "@/shared/framing";
import { svgSize } from "@/shared/storage";
import type { ArtworkRenderer } from "../application/ports";
import {
  cutLineSvg,
  printPixels,
  showcasePixels,
  watermarkSvg,
} from "../domain/derivatives";

/**
 * Adapter de imagem com `sharp` (libvips): gira, recorta e leva o recorte
 * a 300 dpi no maior tamanho; a vitrine sai do arquivo de impressão, com a
 * linha de corte e a marca d'água por cima.
 */
export const sharpRenderer: ArtworkRenderer = {
  async render({ bytes, kind, framing, format }) {
    const source = Buffer.from(bytes);
    const print = printPixels(format);

    // Imagem em pixels e quantos pixels há por unidade do enquadramento
    let raster: Buffer;
    let unitsSize: { width: number; height: number };
    let pxPerUnit: number;
    if (kind === "SVG") {
      const view = svgSize(bytes);
      if (!view) throw new Error("SVG sem viewBox nem largura e altura");
      unitsSize = view;
      const crop = framing ?? fullFraming(format, view);
      // Na densidade padrão (72) o SVG sai com `base.width` px: calcula a
      // densidade que dá ao recorte exatamente os pixels da impressão
      const base = await sharp(source).metadata();
      if (!base.width) throw new Error("Não foi possível ler o SVG");
      const wanted = print.width / crop.width; // px por unidade do viewBox
      const density = (72 * wanted * view.width) / base.width;
      raster = await sharp(source, { density, limitInputPixels: 4e8 })
        .png()
        .toBuffer();
      const meta = await sharp(raster).metadata();
      pxPerUnit = meta.width! / view.width;
    } else {
      raster = source;
      const meta = await sharp(source).metadata();
      unitsSize = { width: meta.width!, height: meta.height! };
      pxPerUnit = 1;
    }

    const crop = framing ?? fullFraming(format, unitsSize);
    const rotated = rotatedSize(
      {
        width: Math.round(unitsSize.width * pxPerUnit),
        height: Math.round(unitsSize.height * pxPerUnit),
      },
      crop.rotation,
    );
    const left = Math.max(0, Math.round(crop.x * pxPerUnit));
    const top = Math.max(0, Math.round(crop.y * pxPerUnit));
    const region = {
      left,
      top,
      width: Math.max(
        1,
        Math.min(rotated.width - left, Math.round(crop.width * pxPerUnit)),
      ),
      height: Math.max(
        1,
        Math.min(rotated.height - top, Math.round(crop.height * pxPerUnit)),
      ),
    };

    const printFile = await sharp(raster, { limitInputPixels: 4e8 })
      .rotate(crop.rotation)
      .extract(region)
      .resize(print.width, print.height, { fit: "fill" })
      .withMetadata({ density: 300 })
      .png({ compressionLevel: 9 })
      .toBuffer();

    const show = showcasePixels(format);
    const showcase = await sharp(printFile)
      .resize(show.width, show.height, { fit: "fill" })
      .composite([
        { input: Buffer.from(cutLineSvg(format, show.width, show.height)) },
        { input: Buffer.from(watermarkSvg(show.width, show.height)) },
      ])
      .webp({ quality: 82 })
      .toBuffer();

    return { print: printFile, showcase };
  },
};
