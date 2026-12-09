import { describe, expect, it } from "vitest";
import { CatalogError } from "./errors";
import {
  applyInput,
  assertProductInput,
  publish,
  unpublish,
  type Product,
  type ProductInput,
} from "./product";
import type { Size } from "./variant";

const input = (overrides: Partial<ProductInput> = {}): ProductInput => ({
  name: "  Gato Astronauta ",
  description: " Um gato no espaço. ",
  categoryId: null,
  imageUrl: null,
  format: "QUADRADO",
  featured: false,
  variants: [
    { size: "8x8", material: "HOLOGRAFICO", priceCents: 1490, active: true },
    { size: "5x5", material: "VINIL_FOSCO", priceCents: 790, active: true },
  ],
  ...overrides,
});

const draft: Product = {
  id: "p1",
  slug: "gato-astronauta",
  name: "",
  description: "",
  categoryId: null,
  imageUrl: null,
  format: "QUADRADO",
  featured: false,
  status: "RASCUNHO",
  publishedAt: null,
  artistId: null,
  artworkId: null,
  variants: [],
};

describe("applyInput", () => {
  it("normaliza o texto, gera os SKUs a partir do slug e ordena as variantes", () => {
    const product = applyInput(draft, input());
    expect(product.name).toBe("Gato Astronauta");
    expect(product.description).toBe("Um gato no espaço.");
    expect(product.variants.map((v) => v.sku)).toEqual([
      "PS-GATO-ASTRONAUTA-5x5-VF",
      "PS-GATO-ASTRONAUTA-8x8-HO",
    ]);
  });

  it("não deixa um produto publicado sem variante ativa", () => {
    const published = { ...draft, status: "PUBLICADO" as const };
    const allInactive = input({
      variants: [
        {
          size: "5x5",
          material: "VINIL_FOSCO",
          priceCents: 790,
          active: false,
        },
      ],
    });
    expect(() => applyInput(published, allInactive)).toThrow(
      "precisa de ao menos uma variante ativa",
    );
  });
});

describe("assertProductInput", () => {
  it.each([
    [{ name: "x" }, "entre 2 e 120"],
    [{ description: "a".repeat(2001) }, "2.000 caracteres"],
    [{ imageUrl: "http://inseguro.com/a.png" }, "https://"],
    [{ imageUrl: "//outro.com/a.png" }, "https://"],
    [{ imageUrl: "javascript:alert(1)" }, "https://"],
  ])("recusa %o", (overrides, message) => {
    expect(() => assertProductInput(input(overrides))).toThrow(message);
  });

  it("aceita imagem https ou caminho do site", () => {
    expect(() =>
      assertProductInput(input({ imageUrl: "https://cdn.exemplo.com/a.png" })),
    ).not.toThrow();
    expect(() =>
      assertProductInput(input({ imageUrl: "/adesivos/gato.png" })),
    ).not.toThrow();
  });

  it("recusa variante repetida e preço fora da faixa", () => {
    const repeated = input({
      variants: [
        { size: "5x5", material: "VINIL_FOSCO", priceCents: 790, active: true },
        { size: "5x5", material: "VINIL_FOSCO", priceCents: 890, active: true },
      ],
    });
    expect(() => assertProductInput(repeated)).toThrow("Variante repetida");
    for (const priceCents of [0, -10, 100_001]) {
      expect(() =>
        assertProductInput(
          input({
            variants: [
              {
                size: "5x5",
                material: "VINIL_FOSCO",
                priceCents,
                active: true,
              },
            ],
          }),
        ),
      ).toThrow(CatalogError);
    }
    expect(() =>
      assertProductInput(
        input({
          variants: [
            {
              size: "1x1" as Size, // tamanho inexistente
              material: "VINIL_FOSCO",
              priceCents: 100,
              active: true,
            },
          ],
        }),
      ),
    ).toThrow("Tamanho ou material inválido");
  });
});

describe("publicação", () => {
  const now = new Date("2026-12-06T12:00:00Z");
  const ready = applyInput(draft, input());

  it("publica com variante ativa e guarda a data da primeira publicação", () => {
    const published = publish(ready, now);
    expect(published.status).toBe("PUBLICADO");
    expect(published.publishedAt).toEqual(now);

    const later = new Date("2027-01-10T12:00:00Z");
    const republished = publish(unpublish(published), later);
    expect(republished.publishedAt).toEqual(now);
  });

  it("recusa transições inválidas", () => {
    expect(() => publish(draft, now)).toThrow("Ative ao menos uma variante");
    expect(() => publish(publish(ready, now), now)).toThrow(
      "já está publicado",
    );
    expect(() => unpublish(ready)).toThrow("Só um produto publicado");
  });
});
