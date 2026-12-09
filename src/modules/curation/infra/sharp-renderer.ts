import sharp, { type OverlayOptions } from "sharp";
import { alphaMask, traceContour } from "@/shared/contour";
import { fullFraming, rotatedSize, type Framing } from "@/shared/framing";
import { svgSize } from "@/shared/storage";
import { OUTLINE_MM, type StickerFormat } from "@/shared/sticker-format";
import type { ArtworkRenderer } from "../application/ports";
import {
  PX_PER_MM,
  contourLayout,
  contourStickerSvg,
  cutFileSvg,
  cutLineSvg,
  printPixels,
  showcasePixels,
  SHOWCASE_LONG_SIDE,
  watermarkSvg,
} from "../domain/derivatives";

const LIMIT = { limitInputPixels: 4e8 };

/** Imagem em pixels, com quantos pixels há por unidade do enquadramento. */
interface Raster {
  bytes: Buffer;
  /** Tamanho em unidades do enquadramento (pixels do PNG, viewBox do SVG). */
  units: { width: number; height: number };
  pxPerUnit: number;
}

/**
 * PNG como veio; SVG renderizado na densidade em que o recorte tem
 * `cropPixels` de largura (o SVG não perde resolução).
 */
async function rasterize(
  bytes: Uint8Array,
  kind: "PNG" | "SVG",
  format: StickerFormat,
  framing: Framing | null,
  cropPixels: number,
): Promise<Raster> {
  const source = Buffer.from(bytes);
  if (kind === "PNG") {
    const meta = await sharp(source).metadata();
    return {
      bytes: source,
      units: { width: meta.width!, height: meta.height! },
      pxPerUnit: 1,
    };
  }
  const view = svgSize(bytes);
  if (!view) throw new Error("SVG sem viewBox nem largura e altura");
  const crop = framing ?? fullFraming(format, view);
  // Na densidade padrão (72) o SVG sai com `base.width` px
  const base = await sharp(source).metadata();
  if (!base.width) throw new Error("Não foi possível ler o SVG");
  const density = (72 * (cropPixels / crop.width) * view.width) / base.width;
  const raster = await sharp(source, { density, ...LIMIT })
    .png()
    .toBuffer();
  const meta = await sharp(raster).metadata();
  return { bytes: raster, units: view, pxPerUnit: meta.width! / view.width };
}

/** Gira, recorta o enquadramento e leva a `width` × `height` px. */
function cropTo(raster: Raster, crop: Framing, width: number, height: number) {
  const k = raster.pxPerUnit;
  const rotated = rotatedSize(
    {
      width: Math.round(raster.units.width * k),
      height: Math.round(raster.units.height * k),
    },
    crop.rotation,
  );
  const left = Math.max(0, Math.round(crop.x * k));
  const top = Math.max(0, Math.round(crop.y * k));
  return sharp(raster.bytes, LIMIT)
    .rotate(crop.rotation)
    .extract({
      left,
      top,
      width: Math.max(
        1,
        Math.min(rotated.width - left, Math.round(crop.width * k)),
      ),
      height: Math.max(
        1,
        Math.min(rotated.height - top, Math.round(crop.height * k)),
      ),
    })
    .resize(width, height, { fit: "fill" });
}

async function showcaseOf(
  image: Buffer,
  overlays: OverlayOptions[],
  format: StickerFormat,
) {
  const meta = await sharp(image).metadata();
  const ratio = meta.width! / meta.height!;
  const size =
    format === "CONTORNO"
      ? ratio >= 1
        ? {
            width: SHOWCASE_LONG_SIDE,
            height: Math.round(SHOWCASE_LONG_SIDE / ratio),
          }
        : {
            width: Math.round(SHOWCASE_LONG_SIDE * ratio),
            height: SHOWCASE_LONG_SIDE,
          }
      : showcasePixels(format);
  const composed = await sharp(image).composite(overlays).png().toBuffer();
  return sharp(composed)
    .resize(size.width, size.height, { fit: "fill" })
    .composite([
      {
        input: Buffer.from(watermarkSvg(size.width, size.height)),
        // No contorno, só sobre o adesivo (o fundo fica transparente)
        blend: "atop",
      },
    ])
    .webp({ quality: 82 })
    .toBuffer();
}

/**
 * Adapter de imagem com `sharp` (libvips): gira, recorta e leva o recorte
 * a 300 dpi no maior tamanho; a vitrine sai do arquivo de impressão, com a
 * linha de corte e a marca d'água por cima. No contorno (D1), traça o corte
 * em volta da arte e gera também o arquivo de corte (SVG em mm).
 */
export const sharpRenderer: ArtworkRenderer = {
  async render({ bytes, kind, framing, format }) {
    const frame = printPixels(format);
    if (format !== "CONTORNO") {
      const raster = await rasterize(bytes, kind, format, framing, frame.width);
      const crop = framing ?? fullFraming(format, raster.units);
      const print = await cropTo(raster, crop, frame.width, frame.height)
        .withMetadata({ density: 300 })
        .png({ compressionLevel: 9 })
        .toBuffer();
      const show = showcasePixels(format);
      const showcase = await sharp(print)
        .resize(show.width, show.height, { fit: "fill" })
        .composite([
          { input: Buffer.from(cutLineSvg(format, show.width, show.height)) },
          { input: Buffer.from(watermarkSvg(show.width, show.height)) },
        ])
        .webp({ quality: 82 })
        .toBuffer();
      return { print, showcase };
    }

    // Contorno: traça o corte na moldura em 300 dpi…
    const preview = await rasterize(bytes, kind, format, framing, frame.width);
    const crop = framing ?? fullFraming(format, preview.units);
    const { data, info } = await cropTo(
      preview,
      crop,
      frame.width,
      frame.height,
    )
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const outline = crop.outlineMm ?? OUTLINE_MM.default;
    const contour = traceContour(alphaMask(data, info.width, info.height), {
      offset: outline * PX_PER_MM,
      bridge: 1 * PX_PER_MM,
      epsilon: 0.25 * PX_PER_MM,
    });
    if (!contour)
      throw new Error("A arte não tem pixels opacos para o contorno");
    // …e refaz a arte já no tamanho final, direto do original
    const layout = contourLayout(contour.polygon);
    const scaledW = Math.round(frame.width * layout.scale);
    const scaledH = Math.round(frame.height * layout.scale);
    const raster =
      kind === "SVG"
        ? await rasterize(bytes, kind, format, framing, scaledW)
        : preview;
    const art = await cropTo(raster, crop, scaledW, scaledH)
      .ensureAlpha()
      .png()
      .toBuffer();
    // Moldura posicionada no arquivo: a parte fora da folha é cortada
    const pad = Math.ceil(Math.max(layout.width, layout.height));
    // (extend e extract em etapas: no mesmo pipeline o extract vem antes)
    const padded = await sharp(art)
      .extend({
        top: pad,
        bottom: pad,
        left: pad,
        right: pad,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      })
      .png()
      .toBuffer();
    const print = await sharp(padded)
      .extract({
        left: Math.round(pad - layout.offset.x),
        top: Math.round(pad - layout.offset.y),
        width: layout.width,
        height: layout.height,
      })
      .withMetadata({ density: 300 })
      .png({ compressionLevel: 9 })
      .toBuffer();

    const sticker = Buffer.from(
      contourStickerSvg(layout.polygon, layout.width, layout.height, "sticker"),
    );
    const base = await sharp({
      create: {
        width: layout.width,
        height: layout.height,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .composite([{ input: sticker }, { input: print }])
      .png()
      .toBuffer();
    const showcase = await showcaseOf(
      base,
      [
        {
          input: Buffer.from(
            contourStickerSvg(
              layout.polygon,
              layout.width,
              layout.height,
              "cut",
            ),
          ),
        },
      ],
      format,
    );
    return {
      print,
      showcase,
      cut: new TextEncoder().encode(
        cutFileSvg(layout.polygon, layout.width, layout.height),
      ),
    };
  },
};
