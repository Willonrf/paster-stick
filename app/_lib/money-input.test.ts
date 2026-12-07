import { describe, expect, it } from "vitest";
import { parsePercent, parseReais, reaisField } from "./money-input";

describe("campos de dinheiro e percentual", () => {
  it.each([
    ["12,90", 1290],
    ["12.9", 1290],
    ["150", 15000],
    [" 0,05 ", 5],
  ])("reais %j → %i centavos", (raw, cents) => {
    expect(parseReais(raw)).toBe(cents);
  });

  it.each(["", "-1", "1,234", "abc", "1.000,00"])("recusa reais %j", (raw) => {
    expect(parseReais(raw)).toBeNull();
  });

  it.each([
    ["10", 1000],
    ["12,5", 1250],
    ["0.01", 1],
  ])("percentual %j → %i bps", (raw, bps) => {
    expect(parsePercent(raw)).toBe(bps);
  });

  it("recusa percentual inválido e formata reais", () => {
    expect(parsePercent("10%")).toBeNull();
    expect(parsePercent("1,234")).toBeNull();
    expect(reaisField(1290)).toBe("12,90");
  });
});
