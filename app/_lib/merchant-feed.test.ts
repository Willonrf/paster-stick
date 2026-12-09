import { describe, expect, it } from "vitest";
import { merchantFeed } from "./merchant-feed";

const product = {
  name: "Gato & Lua",
  slug: "gato-lua",
  description: "",
  imageUrl: "/mockups/gato.webp",
  categoryName: "Animais",
  format: "REDONDO" as const,
  variants: [
    {
      size: "8x8" as const,
      material: "HOLOGRAFICO" as const,
      sku: "PS-GATO-LUA-8x8-HO",
      priceCents: 1490,
      active: true,
    },
    {
      size: "5x5" as const,
      material: "VINIL_FOSCO" as const,
      sku: "PS-GATO-LUA-5x5-VF",
      priceCents: 790,
      active: true,
    },
  ],
};

describe("merchantFeed", () => {
  it("um item por variante, agrupado pelo produto, com preço em BRL", () => {
    const xml = merchantFeed([product]);
    expect(xml.match(/<item>/g)).toHaveLength(2);
    expect(xml).toContain("<g:id>PS-GATO-LUA-8x8-HO</g:id>");
    expect(xml).toContain("<g:item_group_id>gato-lua</g:item_group_id>");
    expect(xml).toContain("<g:price>14.90 BRL</g:price>");
    expect(xml).toContain("<g:price>7.90 BRL</g:price>");
    expect(xml).toContain(
      "<g:image_link>http://localhost:3000/mockups/gato.webp</g:image_link>",
    );
    expect(xml).toContain("<g:size>⌀ 8 cm</g:size>");
    expect(xml).toContain("<g:material>Holográfico</g:material>");
  });

  it("escapa o texto e cria uma descrição quando falta", () => {
    const xml = merchantFeed([product]);
    expect(xml).toContain(
      "<title>Adesivo Gato &amp; Lua - ⌀ 8 cm · Holográfico</title>",
    );
    expect(xml).toContain("Adesivo Gato &amp; Lua em ⌀ 8 cm · holográfico.");
  });

  it("deixa de fora produto sem imagem", () => {
    expect(merchantFeed([{ ...product, imageUrl: null }])).not.toContain(
      "<item>",
    );
  });
});
