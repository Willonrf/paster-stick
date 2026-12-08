import { describe, expect, it } from "vitest";
import { pngHeader } from "../../../tests/support/files";
import { detectFileKind, pngInfo } from "./inspect";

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
    });
  });

  it("recusa cabeçalho incompleto ou sem IHDR", () => {
    expect(pngInfo(pngHeader(10, 10).slice(0, 20))).toBeNull();
    const broken = pngHeader(10, 10);
    broken.set(text("IDAT"), 12);
    expect(pngInfo(broken)).toBeNull();
    expect(pngInfo(pngHeader(0, 10))).toBeNull();
  });
});
