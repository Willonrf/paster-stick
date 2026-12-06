import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, assertSettings, formatLeadTime } from "./settings";
import { assertCategoryName } from "./category";

describe("configurações do catálogo", () => {
  it("aceita os padrões e recusa valores fora da faixa", () => {
    expect(() => assertSettings(DEFAULT_SETTINGS)).not.toThrow();
    expect(() =>
      assertSettings({ ...DEFAULT_SETTINGS, productionDays: 0 }),
    ).toThrow("O prazo de produção deve ficar entre 1 e 60.");
    expect(() =>
      assertSettings({ ...DEFAULT_SETTINGS, newBadgeDays: 1.5 }),
    ).toThrow("selo Novo");
    expect(() =>
      assertSettings({ ...DEFAULT_SETTINGS, bestSellerCount: 51 }),
    ).toThrow("Mais Vendidos");
  });

  it("formata o prazo de produção (fonte única, N9)", () => {
    expect(formatLeadTime(1)).toBe("Produção em 1 dia útil");
    expect(formatLeadTime(5)).toBe("Produção em até 5 dias úteis");
  });
});

describe("categoria", () => {
  it("valida o nome", () => {
    expect(assertCategoryName("  Animais ")).toBe("Animais");
    expect(() => assertCategoryName("a")).toThrow("entre 2 e 60");
  });
});
