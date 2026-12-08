import { describe, expect, it } from "vitest";
import {
  ARTWORK_MAX_BYTES,
  MIN_LONG_SIDE_PX,
  checkDeclaredFile,
  checkUploadedFile,
  pixelsFor,
} from "./artwork-file";

describe("arquivo da arte", () => {
  it("300 dpi: 12 cm + 2 × 2 mm de sangria = 1465 px; 9 cm + sangria = 1111 px", () => {
    expect(MIN_LONG_SIDE_PX).toBe(1465);
    expect(pixelsFor(90 + 4)).toBe(1111);
    expect(pixelsFor(124)).toBe(1465);
  });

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

  it("depois do upload: o conteúdo manda, não a extensão", () => {
    expect(
      checkUploadedFile({ declared: "SVG", detected: "SVG", size: 10 }),
    ).toEqual({ width: null, height: null });
    expect(() =>
      checkUploadedFile({ declared: "PNG", detected: "PDF", size: 10 }),
    ).toThrow("O arquivo é PDF, mas foi enviado como PNG");
    expect(() =>
      checkUploadedFile({ declared: "PNG", detected: null, size: 10 }),
    ).toThrow("não é PNG, PDF nem SVG");
  });

  it("PNG precisa da resolução para 12 cm em 300 dpi", () => {
    expect(
      checkUploadedFile({
        declared: "PNG",
        detected: "PNG",
        size: 10,
        png: { width: 1110, height: 1465 },
      }),
    ).toEqual({ width: 1110, height: 1465 });
    expect(() =>
      checkUploadedFile({
        declared: "PNG",
        detected: "PNG",
        size: 10,
        png: { width: 1464, height: 1000 },
      }),
    ).toThrow("Resolução baixa: 1464 × 1000 px");
    expect(() =>
      checkUploadedFile({
        declared: "PNG",
        detected: "PNG",
        size: 10,
        png: null,
      }),
    ).toThrow("dimensões");
    expect(() =>
      checkUploadedFile({
        declared: "SVG",
        detected: "SVG",
        size: ARTWORK_MAX_BYTES + 1,
      }),
    ).toThrow("50 MB");
  });
});
