import { describe, expect, it } from "vitest";
import {
  A4,
  MARK_INSET_MM,
  SAMPLES,
  calibrationCutSvg,
  calibrationPrintSvg,
} from "./calibration";

describe("folha de calibração", () => {
  it("é uma A4 em milímetros", () => {
    for (const svg of [calibrationPrintSvg(), calibrationCutSvg()]) {
      expect(svg).toContain('width="210mm" height="297mm"');
      expect(svg).toContain('viewBox="0 0 210 297"');
    }
  });

  it("as amostras (com sangria) ficam dentro da área das marcas e não se sobrepõem", () => {
    const inner = MARK_INSET_MM + 5;
    const boxes = SAMPLES.map((s) => ({
      x0: s.x - 2,
      y0: s.y - 2,
      x1: s.x + s.width + 2,
      y1: s.y + s.height + 2,
    }));
    for (const b of boxes) {
      expect(b.x0).toBeGreaterThan(inner);
      expect(b.y0).toBeGreaterThan(inner);
      expect(b.x1).toBeLessThan(A4.width - inner);
      expect(b.y1).toBeLessThan(A4.height - inner);
    }
    for (const [i, a] of boxes.entries()) {
      for (const b of boxes.slice(i + 1)) {
        const overlap =
          a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
        expect(overlap).toBe(false);
      }
    }
  });

  it("o arquivo de corte tem um contorno por amostra, sem preenchimento", () => {
    const cut = calibrationCutSvg();
    expect(cut.match(/<(rect|circle) (x|cx)=/g)).toHaveLength(
      SAMPLES.length + 1, // + o quadrado da marca de registro
    );
    expect(cut).toContain('fill="none"');
    expect(cut).not.toContain("#EC4899");
  });

  it("retrato de 5 cm mede 3,75 × 5 cm", () => {
    expect(SAMPLES.find((s) => s.label === "Retrato 5 cm")).toMatchObject({
      width: 37.5,
      height: 50,
    });
  });
});
