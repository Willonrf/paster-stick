import { describe, expect, it } from "vitest";
import { badgesFor, bestSellerWindowStart } from "./badges";

const now = new Date("2026-12-06T12:00:00Z");
const daysAgo = (days: number) =>
  new Date(now.getTime() - days * 24 * 60 * 60 * 1000);

describe("selos calculados", () => {
  const context = { now, newDays: 30, bestSellerIds: new Set(["top"]) };

  it("'Novo' só dentro da janela de dias configurada", () => {
    expect(badgesFor({ id: "a", publishedAt: daysAgo(29) }, context)).toEqual([
      "NOVO",
    ]);
    expect(badgesFor({ id: "a", publishedAt: daysAgo(30) }, context)).toEqual(
      [],
    );
    expect(badgesFor({ id: "a", publishedAt: null }, context)).toEqual([]);
  });

  it("'Mais Vendido' vem do ranking, junto com 'Novo' quando os dois valem", () => {
    expect(badgesFor({ id: "top", publishedAt: daysAgo(1) }, context)).toEqual([
      "NOVO",
      "MAIS_VENDIDO",
    ]);
    expect(badgesFor({ id: "top", publishedAt: daysAgo(90) }, context)).toEqual(
      ["MAIS_VENDIDO"],
    );
  });

  it("a janela do ranking é de 30 dias", () => {
    expect(bestSellerWindowStart(now)).toEqual(daysAgo(30));
  });
});
