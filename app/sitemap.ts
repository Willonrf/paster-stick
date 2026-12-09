import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { listProductsForSitemap } from "@/modules/catalog";
import { absoluteUrl } from "@/shared/site";
import { listPartnerArtists } from "./_lib/partner-artists";

/** Páginas públicas da loja para os buscadores (gerado a cada pedido do arquivo). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection(); // lê o banco: nunca no build
  const [products, artists] = await Promise.all([
    listProductsForSitemap(),
    listPartnerArtists(),
  ]);
  const pages = ["/", "/adesivos", "/artistas", "/manifesto"].map((path) => ({
    url: absoluteUrl(path),
  }));
  const policies = ["trocas", "privacidade", "cookies"].map((p) => ({
    url: absoluteUrl(`/politicas/${p}`),
  }));
  return [
    ...pages,
    ...products.map((p) => ({
      url: absoluteUrl(`/adesivos/${p.slug}`),
      lastModified: p.updatedAt,
    })),
    ...artists.map((a) => ({ url: absoluteUrl(`/artistas/${a.slug}`) })),
    ...policies,
  ];
}
