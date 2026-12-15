import { describe, expect, it } from "vitest";
import { pngHeader } from "../../../tests/support/files";
import { detectFileKind, pdfPageSize, pngInfo, svgSize } from "./inspect";

const text = (s: string) => new TextEncoder().encode(s);

describe("tipo pelo conteúdo", () => {
  it("reconhece PNG, PDF e SVG", () => {
    expect(detectFileKind(pngHeader(10, 10))).toBe("PNG");
    expect(detectFileKind(text("%PDF-1.7\n%âãÏÓ"))).toBe("PDF");
    expect(
      detectFileKind(text('<svg xmlns="http://www.w3.org/2000/svg">')),
    ).toBe("SVG");
    expect(
      detectFileKind(
        text(
          '﻿<?xml version="1.0"?>\n<!-- Inkscape -->\n<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x">\n<svg>',
        ),
      ),
    ).toBe("SVG");
  });

  it("não se engana com extensão trocada ou texto qualquer", () => {
    expect(detectFileKind(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull(); // JPEG
    expect(detectFileKind(text("<html><svg>"))).toBeNull();
    expect(detectFileKind(text("svg"))).toBeNull();
    expect(detectFileKind(new Uint8Array())).toBeNull();
  });
});

describe("dimensões do PNG", () => {
  it("lê largura e altura do IHDR", () => {
    expect(pngInfo(pngHeader(1465, 1110))).toEqual({
      width: 1465,
      height: 1110,
      alpha: false,
    });
  });

  it("reconhece a transparência: tipo de cor com alfa ou chunk tRNS", async () => {
    expect(pngInfo(pngHeader(10, 10, 33, 6))?.alpha).toBe(true);
    const { default: sharp } = await import("sharp");
    const palette = new Uint8Array(
      await sharp({
        create: {
          width: 4,
          height: 4,
          channels: 4,
          background: { r: 255, g: 0, b: 0, alpha: 0.5 },
        },
      })
        .png({ palette: true })
        .toBuffer(),
    );
    expect(palette[25]).toBe(3); // paleta: a transparência vem no tRNS
    expect(pngInfo(palette)?.alpha).toBe(true);
  });

  it("recusa cabeçalho incompleto ou sem IHDR", () => {
    expect(pngInfo(pngHeader(10, 10).slice(0, 20))).toBeNull();
    const broken = pngHeader(10, 10);
    broken.set(text("IDAT"), 12);
    expect(pngInfo(broken)).toBeNull();
    expect(pngInfo(pngHeader(0, 10))).toBeNull();
  });
});

describe("tamanho de SVG e PDF", () => {
  it("SVG pelo viewBox ou por width/height", () => {
    expect(svgSize(text('<svg xmlns="x" viewBox="0 0 94 124">'))).toEqual({
      width: 94,
      height: 124,
    });
    expect(svgSize(text("<svg viewBox='-5,-5 100.5,100.5'>"))).toEqual({
      width: 100.5,
      height: 100.5,
    });
    expect(svgSize(text('<svg width="124mm" height="94mm">'))).toEqual({
      width: 124,
      height: 94,
    });
    expect(svgSize(text("<svg>"))).toBeNull();
    expect(svgSize(text('<svg viewBox="0 0 0 10">'))).toBeNull();
  });

  it("PDF pelo primeiro MediaBox", () => {
    expect(
      pdfPageSize(
        text(
          "%PDF-1.7\n3 0 obj\n<< /Type /Page /MediaBox [0 0 351.5 351.5] >>",
        ),
      ),
    ).toEqual({ width: 351.5, height: 351.5 });
    expect(pdfPageSize(text("<< /MediaBox [ 10 20 276.5 371.5 ] >>"))).toEqual({
      width: 266.5,
      height: 351.5,
    });
    expect(pdfPageSize(text("%PDF-1.7\nsem página"))).toBeNull();
  });
});
