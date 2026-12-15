import type { SearchFilters } from "@/modules/catalog";

type Material = NonNullable<SearchFilters["material"]>;

/** Páginas de entrada por material: texto fixo, para quem busca pelo acabamento. */
export const MATERIAL_PAGES: Record<
  string,
  { material: Material; name: string; heading: string; intro: string }
> = {
  "vinil-fosco": {
    material: "VINIL_FOSCO",
    name: "Vinil fosco",
    heading: "Adesivos de vinil fosco",
    intro:
      "Acabamento sem brilho, que não reflete a luz: as cores ficam sóbrias e o traço do artista aparece nítido de qualquer ângulo.\n\nResistente à água e ao sol, cola em notebook, garrafa, caderno e capinha.",
  },
  "vinil-brilho": {
    material: "VINIL_BRILHO",
    name: "Vinil brilho",
    heading: "Adesivos de vinil brilho",
    intro:
      "Acabamento brilhante, com cores vivas e contraste forte, como uma foto impressa.\n\nResistente à água e ao sol, cola em notebook, garrafa, caderno e capinha.",
  },
  holografico: {
    material: "HOLOGRAFICO",
    name: "Holográfico",
    heading: "Adesivos holográficos",
    intro:
      "Vinil com efeito holográfico: a arte muda de cor conforme a luz bate.\n\nPerfeito para quem quer um adesivo que chama atenção no notebook, na garrafa ou no caderno.",
  },
};

export const materialPage = (slug: string) =>
  Object.hasOwn(MATERIAL_PAGES, slug) ? MATERIAL_PAGES[slug] : null;
