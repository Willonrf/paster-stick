import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { parseSearchParams, toSearchParams } from "./search";

describe("filtros da busca", () => {
  it("lê os parâmetros da URL", () => {
    expect(
      parseSearchParams({
        busca: " gato ",
        categoria: "animais",
        material: "HOLOGRAFICO",
        tamanho: "8x8",
        preco_min: "5,50",
        preco_max: "20",
        ordem: "menor-preco",
        pagina: "2",
      }),
    ).toEqual({
      query: "gato",
      category: "animais",
      material: "HOLOGRAFICO",
      size: "8x8",
      minPriceCents: 550,
      maxPriceCents: 2000,
      sort: "menor-preco",
      page: 2,
    });
  });

  it("ignora valores inválidos e inverte a faixa de preço trocada", () => {
    expect(
      parseSearchParams({
        categoria: "../etc",
        material: "PAPEL",
        tamanho: "1x1",
        preco_min: "30",
        preco_max: "10",
        ordem: "aleatorio",
        pagina: "-3",
        busca: ["", "outro"],
      }),
    ).toEqual({
      query: undefined,
      category: undefined,
      material: undefined,
      size: undefined,
      minPriceCents: 1000,
      maxPriceCents: 3000,
      sort: "novidades",
      page: 1,
    });
    expect(
      parseSearchParams({ preco_min: "abc" }).minPriceCents,
    ).toBeUndefined();
  });

  it("ida e volta pela URL preserva os filtros", () => {
    const filters = fc.record({
      busca: fc.option(fc.stringMatching(/^[a-z]{1,10}$/), { nil: undefined }),
      categoria: fc.option(fc.stringMatching(/^[a-z0-9-]{1,20}$/), {
        nil: undefined,
      }),
      material: fc.constantFrom(undefined, "VINIL_FOSCO", "HOLOGRAFICO"),
      tamanho: fc.constantFrom(undefined, "5x5", "12x12"),
      preco_min: fc.option(fc.integer({ min: 0, max: 50_000 }), {
        nil: undefined,
      }),
      ordem: fc.constantFrom(undefined, "nome", "maior-preco"),
      pagina: fc.integer({ min: 1, max: 50 }),
    });
    fc.assert(
      fc.property(filters, (raw) => {
        const parsed = parseSearchParams({
          ...raw,
          preco_min:
            raw.preco_min === undefined
              ? undefined
              : String(raw.preco_min / 100),
          pagina: String(raw.pagina),
        });
        const again = parseSearchParams(
          Object.fromEntries(toSearchParams(parsed)),
        );
        expect(again).toEqual(parsed);
      }),
    );
  });
});
