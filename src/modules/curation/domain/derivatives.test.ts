import { describe, expect, it } from "vitest";
import {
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
});
