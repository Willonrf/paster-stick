import type { EntityManager } from "typeorm";
import type { Category } from "../domain/category";
import type { Product } from "../domain/product";
import type { SearchFilters } from "../domain/search";
import type { CatalogSettings } from "../domain/settings";
import type { Variant } from "../domain/variant";
import type { StickerFormat } from "@/shared/sticker-format";

/** Produto como aparece em listas (vitrine, busca). */
export interface ProductSummaryRow {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  categoryName: string | null;
  /** Menor preço entre as variantes ativas (que atendem aos filtros, na busca). */
  priceFromCents: number;
  publishedAt: Date | null;
  /** Artista dono da arte; null = produto da casa. */
  artistId: string | null;
}

export interface ProductDetailRow extends ProductSummaryRow {
  description: string;
  format: StickerFormat;
  categorySlug: string | null;
  variants: Variant[];
}

/** Variante vista pelo carrinho: preço atual e se ainda pode ser comprada. */
export interface PurchasableVariant {
  sku: string;
  productId: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  format: StickerFormat;
  size: Variant["size"];
  material: Variant["material"];
  priceCents: number;
  /** Produto publicado e variante ativa. */
  available: boolean;
}

export interface AdminProductRow {
  id: string;
  slug: string;
  name: string;
  status: Product["status"];
  featured: boolean;
  categoryName: string | null;
  activeVariants: number;
  priceFromCents: number | null;
  updatedAt: Date;
}

/** Produto criado a partir de uma arte aprovada (curadoria). */
export interface ArtworkProductRow {
  id: string;
  slug: string;
  status: Product["status"];
}

export interface ListOptions {
  featured?: boolean;
  ids?: readonly string[];
  artistId?: string;
  limit: number;
}

export interface CatalogRepository {
  // Escrita (dentro da transação do caso de uso)
  findProduct(manager: EntityManager, id: string): Promise<Product | null>;
  slugTaken(manager: EntityManager, slug: string): Promise<boolean>;
  insertProduct(
    manager: EntityManager,
    product: Omit<Product, "id">,
  ): Promise<string>;
  /** Grava o produto; variantes fora da lista ficam inativas (nunca são apagadas). */
  updateProduct(manager: EntityManager, product: Product): Promise<void>;
  /** Liga a arte (da casa) ao produto e troca a imagem de vitrine. */
  setArtwork(
    manager: EntityManager,
    id: string,
    artworkId: string,
    imageUrl: string | null,
  ): Promise<void>;
  categoryExists(manager: EntityManager, id: string): Promise<boolean>;
  findCategory(manager: EntityManager, id: string): Promise<Category | null>;
  updateCategoryPage(
    manager: EntityManager,
    id: string,
    page: Pick<Category, "heading" | "description">,
  ): Promise<void>;
  categorySlugTaken(manager: EntityManager, slug: string): Promise<boolean>;
  insertCategory(
    manager: EntityManager,
    category: Omit<Category, "id">,
  ): Promise<Category>;
  getSettings(manager: EntityManager): Promise<CatalogSettings>;
  saveSettings(
    manager: EntityManager,
    settings: CatalogSettings,
  ): Promise<void>;

  // Leitura
  /** `inStore`: só categorias com produto publicado (as que a loja mostra). */
  listCategories(
    manager: EntityManager,
    options?: { inStore?: boolean },
  ): Promise<Category[]>;
  listPublished(
    manager: EntityManager,
    options: ListOptions,
  ): Promise<ProductSummaryRow[]>;
  search(
    manager: EntityManager,
    filters: SearchFilters,
    rankedIds: readonly string[],
    pageSize: number,
  ): Promise<{ rows: ProductSummaryRow[]; total: number }>;
  findPublishedBySlug(
    manager: EntityManager,
    slug: string,
  ): Promise<ProductDetailRow | null>;
  listForAdmin(manager: EntityManager): Promise<AdminProductRow[]>;
  /** Arte da curadoria de cada SKU (produtos da casa: null). */
  artworksBySku(
    manager: EntityManager,
    skus: readonly string[],
  ): Promise<Map<string, string | null>>;
  findVariantsBySku(
    manager: EntityManager,
    skus: readonly string[],
  ): Promise<PurchasableVariant[]>;
  /** Produtos à venda com as variantes ativas (feed do Google Merchant). */
  listPublishedDetails(manager: EntityManager): Promise<ProductDetailRow[]>;
  /** Produtos à venda (endereço e última alteração), para o sitemap. */
  sitemapProducts(
    manager: EntityManager,
  ): Promise<{ slug: string; updatedAt: Date }[]>;
  /** Artistas com produto à venda, publicação mais recente primeiro. */
  artistsInStore(
    manager: EntityManager,
  ): Promise<{ artistId: string; products: number }[]>;
  findByArtwork(
    manager: EntityManager,
    artworkId: string,
  ): Promise<ArtworkProductRow | null>;
  /** Artista de cada produto (só os de artistas aparecem no mapa). */
  artistsOf(
    manager: EntityManager,
    productIds: readonly string[],
  ): Promise<Map<string, string>>;
}

/**
 * Ranking de vendas para o selo "Mais Vendido". Os pedidos são de outro módulo
 * (ordering): o catálogo só conhece esta porta.
 */
export interface SalesRanking {
  topProductIds(since: Date, limit: number): Promise<string[]>;
}

export type RecordAuditLog = (
  manager: EntityManager,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  },
) => Promise<void>;
