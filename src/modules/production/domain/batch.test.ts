import { describe, expect, it } from "vitest";
import {
  JOB_STAGE_FOR,
  cutOutline,
  nextBatchStatus,
  parseCutSvg,
  parsePieceId,
  pieceId,
  pieceOutline,
  pieceSize,
  sheetOutlines,
  DEFAULT_SHEET_MARGINS,
  assertSheetMargins,
  sheetArea,
  sheetCapacity,
  sheetCutSvg,
  sizeMm,
  toSheet,
  type BatchPlacement,
} from "./batch";
import { sheetPdfContent } from "./sheet-pdf";

const at = (over: Partial<BatchPlacement> = {}): BatchPlacement => ({
  jobId: "j1",
  unit: 1,
  x: 20,
  y: 30,
  width: 54,
  height: 54,
  rotated: false,
  ...over,
});

describe("lote de impressão", () => {
  it("estados em ordem e etapa do item para cada um", () => {
    expect(nextBatchStatus("MONTADO")).toBe("IMPRESSO");
    expect(nextBatchStatus("CONFERIDO")).toBeNull();
    expect(JOB_STAGE_FOR.CONFERIDO).toBe("CONCLUIDO");
  });

  it("área útil da A4 e medidas das peças com a sangria", () => {
    expect(sheetArea()).toEqual({ width: 174, height: 260, gap: 4 });
    expect(sheetCapacity(DEFAULT_SHEET_MARGINS)).toEqual([
      { sizeCm: 5, perSheet: 12 },
      { sizeCm: 8, perSheet: 6 },
      { sizeCm: 12, perSheet: 2 },
    ]);
    expect(sizeMm("8x8")).toBe(80);
    expect(sizeMm("8x5")).toBeNull();
    expect(pieceSize({ format: "QUADRADO", size: "12x12" }, null)).toEqual({
      width: 124,
      height: 124,
    });
    expect(
      pieceSize({ format: "RETANGULAR_RETRATO", size: "8x8" }, null),
    ).toEqual({ width: 64, height: 84 });
    // contorno: arquivo de 12 cm reduzido para 6 cm
    expect(
      pieceSize(
        { format: "CONTORNO", size: "5x5" },
        { widthMm: 124, heightMm: 96 },
      ),
    ).toEqual({ width: expect.closeTo(51.667, 3), height: 40 });
    expect(pieceSize({ format: "CONTORNO", size: "5x5" }, null)).toBeNull();
    expect(pieceSize({ format: "OVAL", size: "5x5" }, null)).toBeNull();
  });

  it("peça girada leva o ponto no sentido horário", () => {
    // 60 × 40 em pé vira 40 × 60 na folha
    const p = at({ width: 40, height: 60, rotated: true });
    expect(toSheet(p, 0, 0)).toEqual({ x: 60, y: 30 });
    expect(toSheet(p, 60, 0)).toEqual({ x: 60, y: 90 });
  });

  it("meia volta e três quartos (encaixe pela forma)", () => {
    // 60 × 40 de ponta-cabeça: o canto de cima vai para baixo à direita
    const flip = at({ width: 60, height: 40, flipped: true });
    expect(toSheet(flip, 0, 0)).toEqual({ x: 80, y: 70 });
    expect(toSheet(flip, 60, 40)).toEqual({ x: 20, y: 30 });
    // três quartos: 40 × 60 na folha, o canto de cima vai para baixo à esquerda
    const three = at({ width: 40, height: 60, rotated: true, flipped: true });
    expect(toSheet(three, 0, 0)).toEqual({ x: 20, y: 90 });
    expect(toSheet(three, 60, 0)).toEqual({ x: 20, y: 30 });
  });

  it("PDF: a imagem gira junto com a peça", () => {
    const content = (p: BatchPlacement) =>
      sheetPdfContent({ placements: [p] }, () => "Im0", "").split("\n")[0];
    // em pé e de ponta-cabeça: mesma caixa, eixos invertidos
    expect(content(at())).toBe(
      "q 153.071 0 0 153.071 56.693 603.78 cm /Im0 Do Q",
    );
    expect(content(at({ flipped: true }))).toBe(
      "q -153.071 0 0 -153.071 209.764 756.85 cm /Im0 Do Q",
    );
  });

  it("contorno: linha no tamanho do item e desenho na folha", () => {
    const contour = {
      widthMm: 124,
      heightMm: 124,
      points: [
        { x: 0, y: 0 },
        { x: 124, y: 0 },
        { x: 0, y: 124 },
      ],
    };
    const piece = pieceOutline({ format: "CONTORNO", size: "6x6" }, contour)!;
    expect(piece.outline[1]).toEqual({ x: 62, y: 0 });
    expect(piece.area).toBeCloseTo((62 * 62) / 2, 6);
    expect(
      pieceOutline({ format: "QUADRADO", size: "6x6" }, contour),
    ).toBeNull();
    const sheet = {
      placements: [
        at({ width: 62, height: 62, flipped: true }),
        at({ jobId: "j2" }),
      ],
    };
    const shapes = (jobId: string) =>
      jobId === "j1"
        ? { format: "CONTORNO" as const, contour }
        : { format: "QUADRADO" as const, contour: null };
    expect(sheetOutlines(sheet, shapes)).toEqual(["M82 92L20 92L82 30Z", null]);
  });

  it("linha de corte por formato, dentro da sangria", () => {
    expect(cutOutline(at(), { format: "QUADRADO", contour: null })).toBe(
      '<rect x="22" y="32" width="50" height="50"/>',
    );
    expect(cutOutline(at(), { format: "REDONDO", contour: null })).toBe(
      '<circle cx="47" cy="57" r="25"/>',
    );
    const contour = {
      widthMm: 10,
      heightMm: 10,
      points: [
        { x: 2, y: 2 },
        { x: 8, y: 2 },
        { x: 5, y: 8 },
      ],
    };
    // peça de 54 mm com arquivo de 10: escala 5,4
    expect(cutOutline(at(), { format: "CONTORNO", contour })).toBe(
      '<path d="M30.8 40.8L63.2 40.8L47 73.2Z"/>',
    );
  });

  it("arquivo de corte da folha: A4 em mm, marcas e uma linha por peça", () => {
    const svg = sheetCutSvg(
      { placements: [at(), at({ jobId: "j2", x: 80 })] },
      () => ({ format: "QUADRADO", contour: null }),
    );
    expect(svg).toContain('width="210mm" height="297mm"');
    expect(svg.match(/<rect x="(22|82)"/g)).toHaveLength(2);
    expect(svg).toContain('fill="#000"'); // marca cheia do canto
  });

  it("id da peça", () => {
    expect(parsePieceId(pieceId("a-b-c", 3))).toEqual({
      jobId: "a-b-c",
      unit: 3,
    });
  });

  it("lê o arquivo de corte do contorno", () => {
    expect(
      parseCutSvg(
        '<svg xmlns="http://www.w3.org/2000/svg" width="124.037mm" height="64.008mm" viewBox="0 0 124.037 64.008"><path d="M2 2L122 2L122 62L2 62Z" fill="none"/></svg>',
      ),
    ).toEqual({
      widthMm: 124.037,
      heightMm: 64.008,
      points: [
        { x: 2, y: 2 },
        { x: 122, y: 2 },
        { x: 122, y: 62 },
        { x: 2, y: 62 },
      ],
    });
    expect(parseCutSvg("<svg/>")).toBeNull();
  });
});

describe("margens da folha", () => {
  const ok = DEFAULT_SHEET_MARGINS;

  it("aceita passos de 0,5 mm dentro dos limites", () => {
    expect(() => assertSheetMargins(ok)).not.toThrow();
    expect(() =>
      assertSheetMargins({
        left: 15,
        top: 18,
        right: 40,
        bottom: 16.5,
        gap: 2,
      }),
    ).not.toThrow();
    expect(
      sheetArea({ left: 15, top: 18, right: 40, bottom: 16.5, gap: 2 }),
    ).toEqual({ width: 155, height: 262.5, gap: 2 });
  });

  it("recusa margem sobre as marcas, o cabeçalho ou a régua, e fora do passo", () => {
    expect(() => assertSheetMargins({ ...ok, left: 14.5 })).toThrow(
      "Margem esquerda",
    );
    expect(() => assertSheetMargins({ ...ok, top: 17 })).toThrow(
      "Margem de cima",
    );
    expect(() => assertSheetMargins({ ...ok, bottom: 15 })).toThrow(
      "Margem de baixo",
    );
    expect(() => assertSheetMargins({ ...ok, right: 41 })).toThrow(
      "Margem direita",
    );
    expect(() => assertSheetMargins({ ...ok, gap: 4.2 })).toThrow(
      "Espaço entre os adesivos",
    );
    expect(() => assertSheetMargins({ ...ok, gap: Number.NaN })).toThrow();
  });

  it("no limite das margens ainda cabe o adesivo de 12 cm", () => {
    const max = { left: 40, top: 40, right: 40, bottom: 40, gap: 10 };
    expect(sheetCapacity(max).at(-1)!.perSheet).toBeGreaterThanOrEqual(1);
  });
});
