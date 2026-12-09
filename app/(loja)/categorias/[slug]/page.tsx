import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  categoryHeading,
  getStoreCategory,
  parseSearchParams,
  searchProducts,
} from "@/modules/catalog";
import { LandingListing } from "../../../_components/landing-listing";

// Uma consulta por requisição, compartilhada entre metadata e página
const getCategory = cache(getStoreCategory);

type Props = PageProps<"/categorias/[slug]">;

const pageOf = async (searchParams: Props["searchParams"]) =>
  parseSearchParams({ pagina: (await searchParams).pagina }).page;

const pathOf = (slug: string, page: number) =>
  page > 1 ? `/categorias/${slug}?pagina=${page}` : `/categorias/${slug}`;

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const category = await getCategory((await params).slug);
  if (!category) return { title: "Categoria não encontrada | Paster Stick" };
  const heading = categoryHeading(category);
  const description =
    category.description.slice(0, 155) ||
    `${heading}: arte de artistas independentes em vinil fosco, brilho e holográfico.`;
  return {
    title: `${heading} | Paster Stick`,
    description,
    alternates: {
      canonical: pathOf(category.slug, await pageOf(searchParams)),
    },
    openGraph: { title: heading, description },
  };
}

/** Página de categoria indexável: título e introdução editados no /adm. */
export default async function CategoryPage({ params, searchParams }: Props) {
  const category = await getCategory((await params).slug);
  if (!category) notFound();
  const page = await pageOf(searchParams);
  const result = await searchProducts(
    parseSearchParams({ categoria: category.slug, pagina: String(page) }),
  );
  return (
    <LandingListing
      heading={categoryHeading(category)}
      intro={category.description}
      crumb={{ name: category.name, path: `/categorias/${category.slug}` }}
      result={result}
      page={page}
      pathOf={(n) => pathOf(category.slug, n)}
      filterHref={`/adesivos?categoria=${category.slug}`}
    />
  );
}
