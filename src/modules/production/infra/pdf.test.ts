import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { pdfText, sheetPdfContent } from "../domain/sheet-pdf";
import { buildPdf } from "./pdf";

describe("PDF do lote", () => {
  it("texto em WinAnsi com acentos e parênteses escapados", () => {
    expect(pdfText("Lote #1 · folha (1/2) é")).toBe(
      "(Lote #1 \\267 folha \\(1/2\\) \\351)",
    );
  });

  it("conteúdo: imagem na posição, girada no sentido horário, marcas e régua", () => {
    const content = sheetPdfContent(
      {
        placements: [
          {
            jobId: "a",
            unit: 1,
            x: 18,
            y: 22,
            width: 54,
            height: 54,
            rotated: false,
          },
          {
            jobId: "a",
            unit: 2,
            x: 80,
            y: 22,
            width: 40,
            height: 60,
            rotated: true,
          },
          {
            jobId: "x",
            unit: 1,
            x: 18,
            y: 90,
            width: 10,
            height: 10,
            rotated: false,
          },
        ],
      },
      (job) => (job === "a" ? "Im0" : null),
      "Lote #3 · Vinil brilho · folha 1/1",
    );
    // 54 mm = 153,071 pt; y = (297 − 22 − 54) mm
    expect(content).toContain(
      "q 153.071 0 0 153.071 51.024 626.457 cm /Im0 Do Q",
    );
    expect(content).toMatch(
      /q 0 -170\.079 113\.386 0 226\.772 779\.528 cm \/Im0 Do Q/,
    );
    expect(content.match(/\/Im0 Do/g)).toHaveLength(2); // sem imagem, sem peça
    expect(content).toContain("re f"); // marca cheia
    expect(content).toContain("(50 mm: confira com uma r\\351gua)");
  });

  it("PDF válido: xref aponta para cada objeto, imagem com alfa vira SMask", () => {
    const pdf = buildPdf(
      [{ content: "q 10 0 0 10 0 0 cm /Im0 Do Q" }, { content: "" }],
      new Map([
        [
          "Im0",
          {
            width: 2,
            height: 1,
            rgb: new Uint8Array([255, 0, 0, 0, 0, 255]),
            alpha: new Uint8Array([255, 0]),
          },
        ],
      ]),
    );
    const text = pdf.toString("latin1");
    expect(text.startsWith("%PDF-1.7")).toBe(true);
    expect(text.match(/\/Type \/Page /g)).toHaveLength(2);
    expect(text).toContain("/SMask");
    const start = Number(/startxref\n(\d+)/.exec(text)![1]);
    expect(text.slice(start, start + 4)).toBe("xref");
    const offsets = [...text.slice(start).matchAll(/^(\d{10}) 00000 n $/gm)];
    offsets.forEach(([, o], i) =>
      expect(text.slice(Number(o)).startsWith(`${i + 1} 0 obj`)).toBe(true),
    );
    // conteúdo da página comprimido e legível
    const page = /stream\n([\s\S]*?)\nendstream/g;
    const streams = [...text.matchAll(page)].map((m) =>
      Buffer.from(m[1], "latin1"),
    );
    expect(
      streams.some((s) => inflateSync(s).toString().includes("/Im0 Do")),
    ).toBe(true);
  });
});
