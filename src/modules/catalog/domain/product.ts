import { isStickerFormat, type StickerFormat } from "@/shared/sticker-format";
import { CatalogError } from "./errors";
import {
  assertVariants,
  skuFor,
  sortVariants,
  type Variant,
  type VariantInput,
} from "./variant";

export const PRODUCT_STATUSES = [
  "RASCUNHO",
  "PUBLICADO",
  "DESPUBLICADO",
] as const;
export type ProductStatus = (typeof PRODUCT_STATUSES)[number];

export const PRODUCT_STATUS_LABELS: Record<ProductStatus, string> = {
  RASCUNHO: "Rascunho",
  PUBLICADO: "Publicado",
  DESPUBLICADO: "Despublicado",
};

/** Produto = uma arte publicada; vendido em variantes (tamanho × material). */
export interface Product {
  id: string;
  slug: string;
  name: string;
  description: string;
  categoryId: string | null;
  imageUrl: string | null;
  /** Formato que a arte respeita (N6); o tamanho da variante é o lado maior. */
  format: StickerFormat;
  featured: boolean;
  status: ProductStatus;
  /** Primeira publicação: base do selo "Novo". */
  publishedAt: Date | null;
  /** Artista dono da arte (conta do identity); null = produto da casa. */
  artistId: string | null;
  /** Arte aprovada na curadoria que originou o produto. */
  artworkId: string | null;
  variants: Variant[];
}

export interface ProductInput {
  name: string;
  description: string;
  categoryId: string | null;
  imageUrl: string | null;
  format: StickerFormat;
  featured: boolean;
  variants: VariantInput[];
}

export function assertProductInput(input: ProductInput): void {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) {
    throw new CatalogError("O nome deve ter entre 2 e 120 caracteres.");
  }
  if (input.description.length > 2000) {
    throw new CatalogError("A descrição pode ter no máximo 2.000 caracteres.");
  }
  if (input.imageUrl && !/^(https:\/\/|\/(?!\/))\S+$/.test(input.imageUrl)) {
    throw new CatalogError(
      "A imagem deve ser um endereço https:// ou um caminho do site.",
    );
  }
  if (!isStickerFormat(input.format)) {
    throw new CatalogError("Escolha o formato do adesivo.");
  }
  assertVariants(input.variants);
}

/** Aplica os dados do formulário ao produto, mantendo slug e SKUs estáveis. */
export function applyInput(
  product: Omit<Product, "variants"> & { variants?: Variant[] },
  input: ProductInput,
): Product {
  assertProductInput(input);
  const variants = sortVariants(
    input.variants.map((v) => ({
      ...v,
      sku: skuFor(product.slug, v.size, v.material),
    })),
  );
  if (product.status === "PUBLICADO" && !variants.some((v) => v.active)) {
    throw new CatalogError(
      "Um produto publicado precisa de ao menos uma variante ativa. Despublique antes.",
    );
  }
  return {
    ...product,
    name: input.name.trim(),
    description: input.description.trim(),
    categoryId: input.categoryId,
    imageUrl: input.imageUrl,
    format: input.format,
    featured: input.featured,
    variants,
  };
}

export function publish(product: Product, now: Date): Product {
  if (product.status === "PUBLICADO") {
    throw new CatalogError("O produto já está publicado.");
  }
  if (!product.variants.some((v) => v.active)) {
    throw new CatalogError(
      "Ative ao menos uma variante com preço antes de publicar.",
    );
  }
  return {
    ...product,
    status: "PUBLICADO",
    publishedAt: product.publishedAt ?? now,
  };
}

export function unpublish(product: Product): Product {
  if (product.status !== "PUBLICADO") {
    throw new CatalogError("Só um produto publicado pode ser despublicado.");
  }
  return { ...product, status: "DESPUBLICADO" };
}
