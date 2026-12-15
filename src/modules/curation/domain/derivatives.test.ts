import { describe, expect, it } from "vitest";
import {
  contourLayout,
  contourStickerSvg,
  cutFileSvg,
  cutLineSvg,
  derivativeKeys,
  printPixels,
  showcasePixels,
  watermarkSvg,
} from "./derivatives";

describe("arquivos derivados da arte", () => {
  it("impressão em 300 dpi no maior tamanho com sangria; vitrine com 1200 px no lado maior", () => {
    expect(printPixels("QUADRADO")).toEqual({ width: 1465, height: 1465 });
    expect(printPixels("RETANGULAR_RETRATO")).toEqual({
      width: 1111,
      height: 1465,
    });
    expect(showcasePixels("RETANGULAR_RETRATO")).toEqual({
      width: 910,
      height: 1200,
    });
    expect(showcasePixels("RETANGULAR_PAISAGEM")).toEqual({
      width: 1200,
      height: 910,
    });
  });

  it("chaves por envio", () => {
    expect(derivativeKeys("s1")).toEqual({
      print: "derivados/s1/impressao.png",
      showcase: "derivados/s1/vitrine.webp",
      cut: "derivados/s1/corte.svg",
    });
  });

  it("marca d'água repetida em diagonal ascendente cobrindo a imagem", () => {
    const svg = watermarkSvg(1200, 1200);
    expect(svg).toContain("rotate(-30)");
    expect(svg.match(/@pasterstick/g)!.length).toBeGreaterThan(20);
    expect(svg).toMatch(/fill-opacity="0\.2\d?"/);
  });

  it("linha de corte: círculo no redondo, retângulo dentro da sangria nos demais", () => {
    expect(cutLineSvg("REDONDO", 1200, 1200)).toContain(
      'rx="580.65" ry="580.65"',
    );
    const rect = cutLineSvg("QUADRADO", 1200, 1200);
    // 2 mm de sangria em 124 mm = 19,35 px de 1200
    expect(rect).toContain('x="19.35" y="19.35" width="1161.29"');
  });

  it("contorno: lado maior do corte em 12 cm, com 2 mm de folga, e SVG em mm", () => {
    const layout = contourLayout([
      { x: 10, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 70 },
      { x: 10, y: 70 },
    ]);
    // 100 px de caixa → 120 mm em 300 dpi (1417,32 px)
    expect(layout.scale).toBeCloseTo(14.1732, 3);
    expect(layout.width).toBe(Math.round(1417.32 + 2 * 23.622));
    expect(layout.polygon[0]).toEqual({
      x: expect.closeTo(23.622, 3),
      y: expect.closeTo(23.622, 3),
    });
    const svg = cutFileSvg(layout.polygon, layout.width, layout.height);
    expect(svg).toMatch(/width="124(\.0\d*)?mm"/); // pixel inteiro
    expect(svg).toMatch(/<path d="M2 2L122 2L122 62L2 62Z"/);
    expect(contourStickerSvg(layout.polygon, 10, 10, "sticker")).toContain(
      'fill="#fff"',
    );
    expect(contourStickerSvg(layout.polygon, 10, 10, "cut")).toContain(
      "stroke-dasharray",
    );
  });
});
