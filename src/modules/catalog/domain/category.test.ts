import { describe, expect, it } from "vitest";
import {
  assertCategoryName,
  assertCategoryPage,
  categoryHeading,
} from "./category";

describe("categoria", () => {
  it("nome entre 2 e 60 caracteres", () => {
    expect(assertCategoryName("  Anime ")).toBe("Anime");
    expect(() => assertCategoryName("A")).toThrow("entre 2 e 60");
  });

  it("título vazio vira o padrão 'Adesivos de <nome>'", () => {
    const page = assertCategoryPage({ heading: "  ", description: " Oi " });
    expect(page).toEqual({ heading: null, description: "Oi" });
    expect(categoryHeading({ name: "Anime", ...page })).toBe(
      "Adesivos de Anime",
    );
    expect(
      categoryHeading({ name: "Anime", heading: "Adesivos de anime e mangá" }),
    ).toBe("Adesivos de anime e mangá");
  });

  it("limita título e introdução", () => {
    expect(() => assertCategoryPage({ heading: "A", description: "" })).toThrow(
      "título",
    );
    expect(() =>
      assertCategoryPage({ heading: "", description: "x".repeat(1001) }),
    ).toThrow("introdução");
  });
});
