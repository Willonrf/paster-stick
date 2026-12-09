import { describe, expect, it } from "vitest";
import {
  JOB_STAGE_FOR,
  cutOutline,
  nextBatchStatus,
  parseCutSvg,
  parsePieceId,
  pieceId,
  pieceSize,
  sheetArea,
  sheetCutSvg,
  sizeMm,
  toSheet,
  type BatchPlacement,
} from "./batch";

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
