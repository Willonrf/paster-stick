import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import {
  MATERIAL_LABELS,
  getProduct as loadProduct,
  variantDimensions,
} from "@/modules/catalog";
import { getPublicArtists } from "@/modules/creator";
import { formatBRL } from "@/shared/money";
import { Badges, ProductArt } from "../../../_components/product-card";
import { lastPostalCode } from "../../../_lib/cart";
import { BuyBox } from "./buy-box";

// Uma consulta por requisição, compartilhada entre metadata e página
const getProduct = cache(loadProduct);

export async function generateMetadata({
  params,
}: PageProps<"/clientzone/produtos/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Adesivo não encontrado | Paster Stick" };
  const description =
    product.description.slice(0, 155) ||
    `Adesivo ${product.name} a partir de ${formatBRL(product.priceFromCents)}. Arte humana, impressão de alta qualidade.`;
  return {
    title: `${product.name} | Paster Stick`,
    description,
    alternates: { canonical: `/clientzone/produtos/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      type: "website",
      images: product.imageUrl ? [product.imageUrl] : undefined,
    },
  };
}

export default async function ProductPage({
  params,
}: PageProps<"/clientzone/produtos/[slug]">) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const [artist] = product.artistId
    ? await getPublicArtists([product.artistId])
    : [];

  const prices = product.variants.map((v) => v.priceCents);
  // Dados estruturados para buscadores (schema.org/Product)
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || undefined,
    image: product.imageUrl ?? undefined,
    sku: product.variants[0]?.sku,
    category: product.categoryName ?? undefined,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "BRL",
      lowPrice: (Math.min(...prices) / 100).toFixed(2),
      highPrice: (Math.max(...prices) / 100).toFixed(2),
      offerCount: product.variants.length,
      availability: "https://schema.org/MadeToOrder",
    },
  };

  return (
    <article className="product-page">
      <script
        type="application/ld+json"
        // JSON.stringify não escapa "<": evita fechar a tag com texto do produto
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <ProductArt
        name={product.name}
        imageUrl={product.imageUrl}
        priority
        size={640}
      />
      <div className="product-info stack">
        <nav aria-label="Navegação estrutural" className="breadcrumb">
          <Link href="/clientzone/produtos">Adesivos</Link>
          {product.categorySlug && (
            <>
              {" / "}
              <Link
                href={`/clientzone/produtos?categoria=${product.categorySlug}`}
              >
                {product.categoryName}
              </Link>
            </>
          )}
        </nav>
        <Badges badges={product.badges} />
        <h1>{product.name}</h1>
        {artist && (
          <p className="product-artist">
            Arte de{" "}
            <Link href={`/clientzone/artistas/${artist.slug}`}>
              {artist.displayName}
            </Link>
          </p>
        )}
        <p className="product-price-lg">
          <span className="product-meta">a partir de </span>
          {formatBRL(product.priceFromCents)}
        </p>
        {product.description && <p>{product.description}</p>}

        <div className="table-wrap">
          <table className="table">
            <caption>Tamanhos, materiais e preços</caption>
            <thead>
              <tr>
                <th scope="col">Medidas</th>
                <th scope="col">Material</th>
                <th scope="col" className="num">
                  Preço
                </th>
              </tr>
            </thead>
            <tbody>
              {product.variants.map((v) => (
                <tr key={v.sku}>
                  <td>{variantDimensions(product.format, v.size)}</td>
                  <td>{MATERIAL_LABELS[v.material]}</td>
                  <td className="num">{formatBRL(v.priceCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <BuyBox
          options={product.variants.map((v) => ({
            sku: v.sku,
            label: `${variantDimensions(product.format, v.size)} · ${MATERIAL_LABELS[v.material]}`,
            priceCents: v.priceCents,
          }))}
          postalCode={await lastPostalCode()}
          leadTime={product.leadTime}
        />

        <p className="lead-time">
          <strong>{product.leadTime}</strong>, depois do pagamento confirmado.
          Cada adesivo é impresso sob demanda.
        </p>
      </div>
    </article>
  );
}
