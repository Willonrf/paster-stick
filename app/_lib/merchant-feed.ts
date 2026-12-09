import {
  MATERIAL_LABELS,
  describeVariant,
  variantDimensions,
  type ProductDetail,
} from "@/modules/catalog";
import { absoluteUrl } from "@/shared/site";

type FeedProduct = Pick<
  ProductDetail,
  | "name"
  | "slug"
  | "description"
  | "imageUrl"
  | "categoryName"
  | "format"
  | "variants"
>;

const escapeXml = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");

const tag = (name: string, value: string | null | undefined) =>
  value ? `<${name}>${escapeXml(value)}</${name}>` : "";

/**
 * Feed de produtos do Google Merchant Center (RSS 2.0 com o namespace g:):
 * um item por variante, agrupados pelo produto. Sem imagem de vitrine o
 * produto fica de fora (o Google exige imagem). Frete e devolução são
 * configurados na conta do Merchant Center.
 */
export function merchantFeed(products: readonly FeedProduct[]): string {
  const items = products
    .filter((p) => p.imageUrl)
    .flatMap((product) =>
      product.variants.map((variant) => {
        const label = describeVariant({ ...variant, format: product.format });
        const description =
          product.description ||
          `Adesivo ${product.name} em ${label.toLowerCase()}. Arte de artista independente, impresso sob demanda.`;
        return [
          "<item>",
          tag("g:id", variant.sku),
          tag("g:item_group_id", product.slug),
          tag("title", `Adesivo ${product.name} - ${label}`),
          tag("description", description),
          tag("link", absoluteUrl(`/adesivos/${product.slug}`)),
          tag("g:image_link", absoluteUrl(product.imageUrl!)),
          tag("g:availability", "in_stock"),
          tag("g:price", `${(variant.priceCents / 100).toFixed(2)} BRL`),
          tag("g:condition", "new"),
          tag("g:brand", "Paster Stick"),
          tag("g:identifier_exists", "no"),
          tag("g:product_type", product.categoryName),
          tag("g:size", variantDimensions(product.format, variant.size)),
          tag("g:material", MATERIAL_LABELS[variant.material]),
          "</item>",
        ].join("");
      }),
    );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0"><channel>',
    tag("title", "Paster Stick"),
    tag("link", absoluteUrl("/")),
    tag("description", "Adesivos de artistas independentes"),
    ...items,
    "</channel></rss>",
  ].join("\n");
}
