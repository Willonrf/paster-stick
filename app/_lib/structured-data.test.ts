import { describe, expect, it } from "vitest";
import {
  artistLd,
  breadcrumbLd,
  organizationLd,
  productLd,
  websiteLd,
} from "./structured-data";

const site = "http://localhost:3000";

const product = {
  name: "Gato Astronauta",
  slug: "gato-astronauta",
  description: "Um gato no espaço.",
  imageUrl: "/mockups/gato.webp",
  categoryName: "Animais",
  format: "QUADRADO" as const,
  variants: [
    {
      size: "5x5" as const,
      material: "VINIL_FOSCO" as const,
      sku: "PS-GATO-ASTRONAUTA-5-VF",
      priceCents: 990,
      active: true,
    },
    {
      size: "12x12" as const,
      material: "HOLOGRAFICO" as const,
      sku: "PS-GATO-ASTRONAUTA-12-HO",
      priceCents: 2490,
      active: true,
    },
  ],
};

describe("productLd", () => {
  it("gera uma oferta por variante, com preço em reais e política de troca", () => {
    const ld = productLd(product, { displayName: "Ana", slug: "ana" });
    expect(ld).toMatchObject({
      "@type": "Product",
      url: `${site}/adesivos/gato-astronauta`,
      image: `${site}/mockups/gato.webp`,
      creator: { name: "Ana", url: `${site}/artistas/ana` },
    });
    const offers = ld.offers as Record<string, unknown>[];
    expect(offers).toHaveLength(2);
    expect(offers[0]).toMatchObject({
      name: "5 × 5 cm · Vinil fosco",
      price: "9.90",
      priceCurrency: "BRL",
      sku: "PS-GATO-ASTRONAUTA-5-VF",
      hasMerchantReturnPolicy: { merchantReturnDays: 7 },
    });
    expect(offers[1]).toMatchObject({ price: "24.90" });
  });

  it("produto da casa, sem imagem nem descrição", () => {
    const ld = productLd({ ...product, imageUrl: null, description: "" });
    expect(ld.creator).toBeUndefined();
    expect(ld.image).toBeUndefined();
    expect(ld.description).toBeUndefined();
  });
});

describe("demais blocos", () => {
  it("breadcrumb numera a partir de 1 com endereços absolutos", () => {
    expect(
      breadcrumbLd([
        { name: "Adesivos", path: "/adesivos" },
        { name: "Gato", path: "/adesivos/gato" },
      ]).itemListElement,
    ).toEqual([
      {
        "@type": "ListItem",
        position: 1,
        name: "Adesivos",
        item: `${site}/adesivos`,
      },
      {
        "@type": "ListItem",
        position: 2,
        name: "Gato",
        item: `${site}/adesivos/gato`,
      },
    ]);
  });

  it("busca do site aponta para /adesivos", () => {
    expect(JSON.stringify(websiteLd())).toContain(
      `${site}/adesivos?busca={search_term_string}`,
    );
  });

  it("organização usa os dados do remetente quando existem", () => {
    expect(organizationLd(null).legalName).toBeUndefined();
    expect(
      organizationLd({ name: "Paster Stick LTDA", email: "oi@ps.com.br" }),
    ).toMatchObject({ legalName: "Paster Stick LTDA", email: "oi@ps.com.br" });
  });

  it("artista vira ProfilePage com as redes em sameAs", () => {
    const ld = artistLd(
      { displayName: "Ana", slug: "ana", bio: null, avatarUrl: null },
      ["https://www.instagram.com/ana/"],
    );
    expect(ld).toMatchObject({
      "@type": "ProfilePage",
      mainEntity: { name: "Ana", sameAs: ["https://www.instagram.com/ana/"] },
    });
  });
});
