import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { slugify, uniqueSlug } from "./slug";

describe("slugify", () => {
  it("remove acentos, pontuação e espaços", () => {
    expect(slugify("  Gato Astronauta — Edição Holográfica! ")).toBe(
      "gato-astronauta-edicao-holografica",
    );
    expect(slugify("Ação & Reação")).toBe("acao-reacao");
  });

  it("sempre gera um slug de URL válido", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 200 }), (text) => {
        const slug = slugify(text);
        expect(slug).toMatch(/^([a-z0-9]+(-[a-z0-9]+)*)?$/);
        expect(slug.length).toBeLessThanOrEqual(80);
      }),
    );
  });
});

describe("uniqueSlug", () => {
  it("acrescenta um número quando o slug já existe", async () => {
    const taken = new Set(["gato", "gato-2"]);
    expect(await uniqueSlug("gato", async (s) => taken.has(s))).toBe("gato-3");
    expect(await uniqueSlug("cachorro", async (s) => taken.has(s))).toBe(
      "cachorro",
    );
    expect(await uniqueSlug("", async () => false)).toBe("produto");
  });
});
