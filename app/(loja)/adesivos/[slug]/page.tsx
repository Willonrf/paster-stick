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
import { JsonLd } from "../../../_components/json-ld";
import { Badges, ProductArt } from "../../../_components/product-card";
import { lastPostalCode } from "../../../_lib/cart";
import { countPageView } from "../../../_lib/funnel";
import { breadcrumbLd, productLd } from "../../../_lib/structured-data";
import { BuyBox } from "./buy-box";
import { ProductZoom } from "./product-zoom";
import { SizeCompare } from "./size-compare";

// Uma consulta por requisição, compartilhada entre metadata e página
const getProduct = cache(loadProduct);

export async function generateMetadata({
  params,
}: PageProps<"/adesivos/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return { title: "Adesivo não encontrado | Paster Stick" };
  const description =
    product.description.slice(0, 155) ||
    `Adesivo ${product.name} a partir de ${formatBRL(product.priceFromCents)}. Arte humana, impressão de alta qualidade.`;
  return {
    title: `${product.name} | Paster Stick`,
    description,
    alternates: { canonical: `/adesivos/${product.slug}` },
    openGraph: {
      title: product.name,
      description,
      type: "website",
      siteName: "Paster Stick",
      locale: "pt_BR",
      images: product.imageUrl ? [product.imageUrl] : undefined,
    },
  };
}

export default async function ProductPage({
  params,
}: PageProps<"/adesivos/[slug]">) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  await countPageView("produto_visto");
  const [artist] = product.artistId
    ? await getPublicArtists([product.artistId])
    : [];

  const alt = artist
    ? `Adesivo ${product.name}, arte de ${artist.displayName}`
    : `Adesivo ${product.name}`;
  // Lado maior de cada tamanho à venda ("8x8" → 80 mm)
  const sizesMm = [...new Set(product.variants.map((v) => v.size))].map(
    (size) => Number(size.split("x")[0]) * 10,
  );

  const crumbs = [
    { name: "Adesivos", path: "/adesivos" },
    ...(product.categorySlug && product.categoryName
      ? [
          {
            name: product.categoryName,
            path: `/categorias/${product.categorySlug}`,
          },
        ]
      : []),
    { name: product.name, path: `/adesivos/${product.slug}` },
  ];

  return (
    <article className="product-page">
      <JsonLd data={[productLd(product, artist), breadcrumbLd(crumbs)]} />
      {product.imageUrl ? (
        <ProductZoom imageUrl={product.imageUrl} alt={alt}>
          <ProductArt
            name={product.name}
            imageUrl={product.imageUrl}
            artistName={artist?.displayName}
            priority
            size={640}
            // Largura do hero no celular (~380 px; no desktop a imagem é maior, mas o zoom abre o original)
            sizes="380px"
          />
        </ProductZoom>
      ) : (
        <ProductArt name={product.name} imageUrl={null} />
      )}
      <div className="product-info stack">
        <nav aria-label="Navegação estrutural" className="breadcrumb">
          <Link href="/adesivos">Adesivos</Link>
          {product.categorySlug && (
            <>
              {" / "}
              <Link href={`/categorias/${product.categorySlug}`}>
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
            <Link href={`/artistas/${artist.slug}`}>{artist.displayName}</Link>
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

        {sizesMm.length > 0 && (
          <section className="stack" aria-labelledby="size-title">
            <h2 id="size-title" className="h3">
              Compare o tamanho
            </h2>
            <SizeCompare
              format={product.format}
              sizesMm={sizesMm}
              imageUrl={product.imageUrl}
            />
          </section>
        )}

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
