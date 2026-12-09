import { describe, expect, it } from "vitest";
import {
  ARTWORK_MAX_BYTES,
  checkDeclaredFile,
  checkUploadedFile,
} from "./artwork-file";

const png = (width: number, height: number) => ({
  declared: "PNG" as const,
  detected: "PNG" as const,
  size: 10,
  dimensions: { width, height },
});

describe("arquivo da arte", () => {
  it("antes do upload: só PNG, PDF e SVG, até 50 MB", () => {
    expect(checkDeclaredFile({ contentType: "image/png", size: 10 })).toBe(
      "PNG",
    );
    expect(
      checkDeclaredFile({ contentType: "application/pdf", size: 10 }),
    ).toBe("PDF");
    expect(checkDeclaredFile({ contentType: "image/svg+xml", size: 10 })).toBe(
      "SVG",
    );
    expect(() =>
      checkDeclaredFile({ contentType: "image/jpeg", size: 10 }),
    ).toThrow("PNG, PDF ou SVG");
    expect(() =>
      checkDeclaredFile({
        contentType: "image/png",
        size: ARTWORK_MAX_BYTES + 1,
      }),
    ).toThrow("o limite é 50 MB");
    expect(() =>
      checkDeclaredFile({ contentType: "image/png", size: 0 }),
    ).toThrow("vazio");
  });

  it("o conteúdo manda, não a extensão", () => {
    expect(() =>
      checkUploadedFile({
        format: "QUADRADO",
        declared: "PNG",
        detected: "PDF",
        size: 10,
        dimensions: null,
      }),
    ).toThrow("O arquivo é PDF, mas foi enviado como PNG");
    expect(() =>
      checkUploadedFile({
        format: "QUADRADO",
        declared: "PNG",
        detected: null,
        size: 10,
        dimensions: null,
      }),
    ).toThrow("não é PNG, PDF nem SVG");
  });

  it("PNG: proporção do formato com sangria e 300 dpi no maior tamanho", () => {
    expect(
      checkUploadedFile({ format: "QUADRADO", ...png(1465, 1465) }),
    ).toEqual({ width: 1465, height: 1465 });
    expect(
      checkUploadedFile({ format: "RETANGULAR_RETRATO", ...png(1111, 1465) }),
    ).toEqual({ width: 1111, height: 1465 });
    expect(
      checkUploadedFile({ format: "RETANGULAR_PAISAGEM", ...png(2930, 2222) }),
    ).toEqual({ width: 2930, height: 2222 });
    expect(() =>
      checkUploadedFile({ format: "QUADRADO", ...png(1000, 1000) }),
    ).toThrow("Resolução baixa: 1000 × 1000 px");
    expect(() =>
      checkUploadedFile({ format: "RETANGULAR_RETRATO", ...png(1465, 1465) }),
    ).toThrow(
      "proporção do formato Retangular (retrato): ela precisa medir 94 × 124 mm",
    );
    expect(() =>
      checkUploadedFile({ format: "RETANGULAR_PAISAGEM", ...png(1111, 1465) }),
    ).toThrow("ex.: 1465 × 1111 px");
  });

  it("PDF e SVG: só a proporção (vetoriais)", () => {
    expect(
      checkUploadedFile({
        format: "REDONDO",
        declared: "SVG",
        detected: "SVG",
        size: 10,
        dimensions: { width: 124, height: 124 },
      }),
    ).toEqual({ width: null, height: null });
    // 94 × 124 mm em pontos: 266,5 × 351,5
    expect(
      checkUploadedFile({
        format: "RETANGULAR_RETRATO",
        declared: "PDF",
        detected: "PDF",
        size: 10,
        dimensions: { width: 266.5, height: 351.5 },
      }),
    ).toEqual({ width: null, height: null });
    expect(() =>
      checkUploadedFile({
        format: "QUADRADO",
        declared: "SVG",
        detected: "SVG",
        size: 10,
        dimensions: { width: 300, height: 400 },
      }),
    ).toThrow("proporção do formato Quadrado");
    expect(() =>
      checkUploadedFile({
        format: "QUADRADO",
        declared: "PDF",
        detected: "PDF",
        size: 10,
        dimensions: null,
      }),
    ).toThrow("tamanho da página do PDF");
    expect(() =>
      checkUploadedFile({
        format: "QUADRADO",
        declared: "SVG",
        detected: "SVG",
        size: ARTWORK_MAX_BYTES + 1,
        dimensions: { width: 1, height: 1 },
      }),
    ).toThrow("50 MB");
  });

  it("com enquadramento: o recorte precisa caber com 300 dpi, não o arquivo inteiro", () => {
    const framing = {
      x: 500,
      y: 0,
      width: 2000,
      height: 2000,
      rotation: 0 as const,
    };
    expect(
      checkUploadedFile({ format: "QUADRADO", ...png(3000, 2000), framing }),
    ).toEqual({ width: 3000, height: 2000 });
    expect(() =>
      checkUploadedFile({
        format: "QUADRADO",
        ...png(3000, 2000),
        framing: { ...framing, width: 1000, height: 1000 },
      }),
    ).toThrow("Resolução baixa no recorte");
    expect(() =>
      checkUploadedFile({
        format: "QUADRADO",
        declared: "PDF",
        detected: "PDF",
        size: 10,
        dimensions: { width: 300, height: 300 },
        framing,
      }),
    ).toThrow("PDF não passa pelo editor");
  });
});

describe("contorno (D1)", () => {
  it("exige fundo transparente: PNG com alfa ou SVG, nunca PDF", () => {
    const ok = {
      declared: "PNG" as const,
      detected: "PNG" as const,
      size: 10,
    };
    expect(
      checkUploadedFile({
        format: "CONTORNO",
        ...ok,
        dimensions: { width: 1465, height: 1465, alpha: true },
      }),
    ).toEqual({ width: 1465, height: 1465 });
    expect(() =>
      checkUploadedFile({
        format: "CONTORNO",
        ...ok,
        dimensions: { width: 1465, height: 1465, alpha: false },
      }),
    ).toThrow("fundo transparente");
    expect(() =>
      checkUploadedFile({
        format: "CONTORNO",
        declared: "PDF",
        detected: "PDF",
        size: 10,
        dimensions: { width: 351.5, height: 351.5 },
      }),
    ).toThrow("PNG com fundo transparente ou SVG");
  });
});
