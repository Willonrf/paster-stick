import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { sharpRenderer } from "./sharp-renderer";

/** Imagem com metade esquerda vermelha e direita azul. */
async function halves(width: number, height: number) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="${width / 2}" height="${height}" fill="#f00"/><rect x="${width / 2}" width="${width / 2}" height="${height}" fill="#00f"/></svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).png().toBuffer());
}

const pixel = async (png: Uint8Array, x: number, y: number) => {
  const { data, info } = await sharp(Buffer.from(png))
    .raw()
    .toBuffer({ resolveWithObject: true });
  const i = (y * info.width + x) * info.channels;
  return [data[i], data[i + 1], data[i + 2]];
};

describe("renderizador de derivados (sharp)", () => {
  it("recorta, leva a 300 dpi e marca a vitrine", async () => {
    const bytes = await halves(3000, 2000);
    // só a metade azul, quadrada
    const { print, showcase } = await sharpRenderer.render({
      bytes,
      kind: "PNG",
      format: "QUADRADO",
      framing: { x: 1500, y: 0, width: 1500, height: 1500, rotation: 0 },
    });
    const meta = await sharp(Buffer.from(print)).metadata();
    expect(meta).toMatchObject({
      format: "png",
      width: 1465,
      height: 1465,
      density: 300,
    });
    expect(await pixel(print, 700, 700)).toEqual([0, 0, 255]);

    const show = await sharp(Buffer.from(showcase)).metadata();
    expect(show).toMatchObject({ format: "webp", width: 1200, height: 1200 });
    // a marca d'água e a linha de corte mudam pixels da vitrine
    const plain = await sharp(Buffer.from(print))
      .resize(1200, 1200)
      .raw()
      .toBuffer();
    const marked = await sharp(Buffer.from(showcase)).raw().toBuffer();
    let changed = 0;
    for (let i = 0; i < plain.length; i += 3 * 97) {
      if (Math.abs(plain[i] - marked[i]) > 8) changed++;
    }
    expect(changed).toBeGreaterThan(200);
  });

  it("gira antes de recortar: 90° põe a metade vermelha em cima", async () => {
    const bytes = await halves(2000, 2000);
    const { print } = await sharpRenderer.render({
      bytes,
      kind: "PNG",
      format: "QUADRADO",
      framing: { x: 0, y: 0, width: 2000, height: 2000, rotation: 90 },
    });
    expect(await pixel(print, 700, 100)).toEqual([255, 0, 0]);
    expect(await pixel(print, 700, 1300)).toEqual([0, 0, 255]);
  });

  it("SVG renderiza na densidade do recorte, sem perder resolução", async () => {
    const svg = new TextEncoder().encode(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 50"><rect width="50" height="50" fill="#f00"/><rect x="50" width="50" height="50" fill="#00f"/></svg>',
    );
    const { print } = await sharpRenderer.render({
      bytes: svg,
      kind: "SVG",
      format: "RETANGULAR_RETRATO",
      framing: null,
    });
    expect(await sharp(Buffer.from(print)).metadata()).toMatchObject({
      width: 1111,
      height: 1465,
    });
    // recorte cheio centralizado: esquerda vermelha, direita azul
    expect(await pixel(print, 100, 700)).toEqual([255, 0, 0]);
    expect(await pixel(print, 1000, 700)).toEqual([0, 0, 255]);
  });
});
