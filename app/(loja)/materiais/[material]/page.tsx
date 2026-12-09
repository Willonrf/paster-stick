import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { parseSearchParams, searchProducts } from "@/modules/catalog";
import { LandingListing } from "../../../_components/landing-listing";
import { materialPage as pageFor } from "../../../_lib/material-pages";

type Props = PageProps<"/materiais/[material]">;

const pageOf = async (searchParams: Props["searchParams"]) =>
  parseSearchParams({ pagina: (await searchParams).pagina }).page;

const pathOf = (slug: string, page: number) =>
  page > 1 ? `/materiais/${slug}?pagina=${page}` : `/materiais/${slug}`;

export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const slug = (await params).material;
  const page = pageFor(slug);
  if (!page) return {};
  const description = page.intro.split("\n")[0].slice(0, 155);
  return {
    title: `${page.heading} | Paster Stick`,
    description,
    alternates: { canonical: pathOf(slug, await pageOf(searchParams)) },
    openGraph: { title: page.heading, description },
  };
}

export default async function MaterialPage({ params, searchParams }: Props) {
  const slug = (await params).material;
  const landing = pageFor(slug);
  if (!landing) notFound();
  const page = await pageOf(searchParams);
  const result = await searchProducts(
    parseSearchParams({ material: landing.material, pagina: String(page) }),
  );
  return (
    <LandingListing
      heading={landing.heading}
      intro={landing.intro}
      crumb={{ name: landing.name, path: `/materiais/${slug}` }}
      result={result}
      page={page}
      pathOf={(n) => pathOf(slug, n)}
      filterHref={`/adesivos?material=${landing.material}`}
    />
  );
}
