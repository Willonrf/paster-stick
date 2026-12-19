import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listProductsForSitemap, listStoreCategories } from "@/modules/catalog";
import { absoluteUrl } from "@/shared/site";
import { MATERIAL_PAGES } from "./_lib/material-pages";
import { listPartnerArtists } from "./_lib/partner-artists";

/** Páginas públicas da loja para os buscadores (gerado a cada pedido do arquivo). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // lê o banco: nunca no build
  const [products, categories, artists] = await Promise.all([
    listProductsForSitemap(),
    listStoreCategories(),
    listPartnerArtists(),
  ]);
  const pages = [
    "/",
    "/adesivos",
    "/artistas",
    "/manifesto",
    "/ajuda",
    "/ajuda/contato",
  ].map((path) => ({
    url: absoluteUrl(path),
  }));
  const policies = ["termos", "trocas", "privacidade", "cookies"].map((p) => ({
    url: absoluteUrl(`/politicas/${p}`),
  }));
  return [
    ...pages,
    ...categories.map((c) => ({ url: absoluteUrl(`/categorias/${c.slug}`) })),
    ...Object.keys(MATERIAL_PAGES).map((m) => ({
      url: absoluteUrl(`/materiais/${m}`),
    })),
    ...products.map((p) => ({
      url: absoluteUrl(`/adesivos/${p.slug}`),
      lastModified: p.updatedAt,
    })),
    ...artists.map((a) => ({ url: absoluteUrl(`/artistas/${a.slug}`) })),
    ...policies,
  ];
}
