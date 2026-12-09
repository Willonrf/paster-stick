import { describeVariant, type ProductDetail } from "@/modules/catalog";
import type { PublicArtist } from "@/modules/creator";
import { absoluteUrl } from "@/shared/site";

/**
 * Dados estruturados (schema.org, JSON-LD) das páginas públicas da loja.
 * Conferir no Rich Results Test do Google ao mudar.
 */

type Ld = Record<string, unknown>;

const CONTEXT = "https://schema.org";
const reais = (cents: number) => (cents / 100).toFixed(2);

/** Arrependimento de 7 dias (CDC art. 49), devolução pelos Correios sem custo. */
const RETURN_POLICY: Ld = {
  "@type": "MerchantReturnPolicy",
  applicableCountry: "BR",
  returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
  merchantReturnDays: 7,
  returnMethod: "https://schema.org/ReturnByMail",
  returnFees: "https://schema.org/FreeReturn",
};

export function organizationLd(
  company: { name: string; email: string } | null,
): Ld {
  return {
    "@context": CONTEXT,
    "@type": "Organization",
    name: "Paster Stick",
    legalName: company?.name,
    email: company?.email,
    url: absoluteUrl("/"),
    logo: absoluteUrl("/icon.svg"),
  };
}

/** Caixa de busca do site nos resultados (busca em /adesivos). */
export function websiteLd(): Ld {
  return {
    "@context": CONTEXT,
    "@type": "WebSite",
    name: "Paster Stick",
    url: absoluteUrl("/"),
    inLanguage: "pt-BR",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${absoluteUrl("/adesivos")}?busca={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function breadcrumbLd(items: { name: string; path: string }[]): Ld {
  return {
    "@context": CONTEXT,
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: item.name,
      item: absoluteUrl(item.path),
    })),
  };
}

/**
 * Produto com uma oferta por variante (tamanho × material). Produção sob
 * demanda: toda variante ativa está disponível.
 */
export function productLd(
  product: Pick<
    ProductDetail,
    | "name"
    | "slug"
    | "description"
    | "imageUrl"
    | "categoryName"
    | "format"
    | "variants"
  >,
  artist?: Pick<PublicArtist, "displayName" | "slug"> | null,
): Ld {
  const url = absoluteUrl(`/adesivos/${product.slug}`);
  return {
    "@context": CONTEXT,
    "@type": "Product",
    name: product.name,
    description: product.description || undefined,
    image: product.imageUrl ? absoluteUrl(product.imageUrl) : undefined,
    url,
    sku: product.variants[0]?.sku,
    category: product.categoryName ?? undefined,
    brand: { "@type": "Brand", name: "Paster Stick" },
    creator: artist
      ? {
          "@type": "Person",
          name: artist.displayName,
          url: absoluteUrl(`/artistas/${artist.slug}`),
        }
      : undefined,
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      name: describeVariant({ ...variant, format: product.format }),
      sku: variant.sku,
      url,
      price: reais(variant.priceCents),
      priceCurrency: "BRL",
      availability: "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      hasMerchantReturnPolicy: RETURN_POLICY,
    })),
  };
}

/** Página do artista parceiro: perfil (ProfilePage) de uma pessoa. */
export function artistLd(
  artist: Pick<PublicArtist, "displayName" | "slug" | "bio" | "avatarUrl">,
  sameAs: string[],
): Ld {
  return {
    "@context": CONTEXT,
    "@type": "ProfilePage",
    url: absoluteUrl(`/artistas/${artist.slug}`),
    mainEntity: {
      "@type": "Person",
      name: artist.displayName,
      description: artist.bio || undefined,
      image: artist.avatarUrl ? absoluteUrl(artist.avatarUrl) : undefined,
      sameAs: sameAs.length ? sameAs : undefined,
    },
  };
}
