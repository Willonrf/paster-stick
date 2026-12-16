import { recordAuditLog } from "@/modules/audit";
import {
  artworkShowcasePath,
  artworkShowcaseUrl,
  getArtworkPrintFiles,
  submitHouseArt,
} from "@/modules/curation";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import type { Framing } from "@/shared/framing";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { makeCatalogAdmin } from "./application/admin";
import { makeCatalogHandlers } from "./application/handlers";
import { makeCatalogQueries } from "./application/queries";
import type { ProductInput } from "./domain/product";
import type { SearchFilters } from "./domain/search";
import type { CatalogSettings } from "./domain/settings";
import { typeormCatalogRepository } from "./infra/catalog.repository";
import { orderingSalesRanking } from "./infra/sales-ranking";

export { catalogSchemas } from "./infra/catalog.schema";
export {
  PRODUTO_DESPUBLICADO,
  PRODUTO_PUBLICADO,
  type ProdutoPublicacaoV1,
} from "./events";
export type { ArtworkProductRow } from "./application/ports";
export { CatalogError } from "./domain/errors";
export { BADGE_LABELS, type Badge } from "./domain/badges";
export type { Category } from "./domain/category";
export { CATEGORY_DESCRIPTION_MAX, categoryHeading } from "./domain/category";
export {
  PRODUCT_STATUS_LABELS,
  type Product,
  type ProductInput,
  type ProductStatus,
} from "./domain/product";
export {
  PAGE_SIZE,
  SORTS,
  SORT_LABELS,
  parseSearchParams,
  toSearchParams,
  type SearchFilters,
  type Sort,
} from "./domain/search";
export {
  DEFAULT_SETTINGS,
  formatLeadTime,
  type CatalogSettings,
} from "./domain/settings";
export {
  MATERIALS,
  MATERIAL_LABELS,
  SIZES,
  SIZE_LABELS,
  SIZE_MM,
  isMaterial,
  isSize,
  type Material,
  type Size,
  type Variant,
  describeVariant,
  variantDimensions,
} from "./domain/variant";
export {
  FORMATS,
  FORMAT_LABELS,
  isStickerFormat,
  type StickerFormat,
} from "@/shared/sticker-format";
export type { AdminProductRow, PurchasableVariant } from "./application/ports";
export type {
  ProductDetail,
  ProductSummary,
  SearchResult,
  Showcase,
} from "./application/queries";

const admin = makeCatalogAdmin({
  repository: typeormCatalogRepository,
  showcasePath: (artworkId) => artworkShowcasePath(artworkId),
  // Embrulhada: curation e catalog se carregam em ciclo
  artworkReady: async (artworkId) =>
    (await getArtworkPrintFiles([artworkId])).has(artworkId),
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  events: outboxEventBus,
});

/** Handlers do worker: arte aprovada vira produto em rascunho. */
export const catalogHandlers = (): EventHandler[] =>
  makeCatalogHandlers({
    repository: typeormCatalogRepository,
    recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
    // Embrulhada: curation e catalog se carregam em ciclo
    showcaseUrl: (artworkId) => artworkShowcaseUrl(artworkId),
  }) as EventHandler[];
const queries = makeCatalogQueries({
  repository: typeormCatalogRepository,
  ranking: orderingSalesRanking,
});

const read = async () => (await getDataSource()).manager;
const write = async <T>(
  run: (manager: Awaited<ReturnType<typeof read>>) => Promise<T>,
) => (await getDataSource()).transaction(run);

// ---------- Vitrine e busca (público) ----------

/** Destaques, novidades, mais vendidos e categorias da vitrine. */
export const getShowcase = async () => queries.showcase(await read());

export const searchProducts = async (filters: SearchFilters) =>
  queries.search(await read(), filters);

/** Produto publicado pelo slug, com variantes ativas, selos e prazo; ou null. */
export const getProduct = async (slug: string) =>
  queries.productBySlug(await read(), slug);

/** Todas as categorias, inclusive vazias (formulários do /adm). */
export const listCategories = async () => queries.categories(await read());

/** Categorias com produto publicado (filtros e atalhos da loja). */
export const listStoreCategories = async () =>
  queries.storeCategories(await read());

/** Categoria com produto à venda, pelo slug (página /categorias/[slug]); ou null. */
export const getStoreCategory = async (slug: string) =>
  queries.storeCategory(await read(), slug);

export const getCatalogSettings = async () => queries.settings(await read());

/** Variantes pelo SKU com preço atual e disponibilidade (carrinho, checkout). */
export const getVariantsBySku = async (skus: readonly string[]) =>
  queries.variantsBySku(await read(), skus);

/** Arte da curadoria de cada SKU (produção: arquivo de impressão). */
export const getArtworksBySku = async (skus: readonly string[]) =>
  typeormCatalogRepository.artworksBySku(await read(), skus);

/** Produtos à venda de um artista, com selos. */
export const getArtistProducts = async (artistId: string) =>
  queries.byArtist(await read(), artistId);

/** Produtos à venda com as variantes ativas (feed do Google Merchant Center). */
export const listProductsForFeed = async () =>
  queries.feedProducts(await read());

/** Produtos à venda (slug e última alteração), para o sitemap. */
export const listProductsForSitemap = async () =>
  queries.sitemapProducts(await read());

/** Artistas com produto à venda (mais recente primeiro) e a contagem. */
export const listArtistsInStore = async () =>
  queries.artistsInStore(await read());

/** Produto criado da arte (qualquer status), ou null: curadoria e "Minhas artes". */
export const getProductByArtwork = async (artworkId: string) =>
  typeormCatalogRepository.findByArtwork(await read(), artworkId);

/** Artista de cada produto (comissão no pedido); produtos da casa ficam fora. */
export const getProductArtists = async (productIds: readonly string[]) =>
  typeormCatalogRepository.artistsOf(await read(), productIds);

// ---------- /adm/catalogo (ADMIN com 2FA, auditado) ----------

export const listProductsForAdmin = async (actor: CurrentUser) =>
  queries.adminProducts(await read(), actor);

export const getProductForAdmin = async (actor: CurrentUser, id: string) =>
  queries.adminProduct(await read(), actor, id);

/** Arquivo da arte enviado pelo navegador ao storage, com o enquadramento. */
export interface HouseArtFile {
  fileKey: string;
  framing: Framing | null;
}

/**
 * Produto novo (rascunho). Com a arte (produto da casa, L7), o arquivo é
 * conferido contra o formato antes de o produto existir: arte recusada não
 * deixa produto pela metade.
 */
export async function createProduct(
  actor: CurrentUser,
  input: ProductInput,
  art?: HouseArtFile,
): Promise<string> {
  if (!art) {
    return write((manager) => admin.createProduct(manager, actor, input));
  }
  admin.checkNewProduct(actor, input);
  const submitted = await submitHouseArt(actor, {
    artworkId: null,
    title: input.name,
    format: input.format,
    ...art,
  });
  return write(async (manager) => {
    const id = await admin.createProduct(manager, actor, input);
    await admin.attachHouseArt(
      manager,
      actor,
      id,
      submitted.artworkId,
      submitted.hasShowcase,
    );
    return id;
  });
}

export const updateProduct = (
  actor: CurrentUser,
  id: string,
  input: ProductInput,
) => write((manager) => admin.updateProduct(manager, actor, id, input));

/**
 * Arte do produto da casa (só ADMIN): o arquivo enviado pelo navegador é
 * conferido e guardado pela curadoria (mesmo editor e mesmos derivados das
 * artes de artista) e ligado ao produto; a vitrine passa a ser a gerada.
 */
export async function attachHouseArt(
  actor: CurrentUser,
  id: string,
  input: HouseArtFile,
) {
  const product = await admin.houseProduct(await read(), actor, id);
  const { artworkId, hasShowcase } = await submitHouseArt(actor, {
    artworkId: product.artworkId,
    title: product.name,
    format: product.format,
    fileKey: input.fileKey,
    framing: input.framing,
  });
  await write((manager) =>
    admin.attachHouseArt(manager, actor, id, artworkId, hasShowcase),
  );
  return artworkId;
}

export const publishProduct = (actor: CurrentUser, id: string) =>
  write((manager) => admin.publishProduct(manager, actor, id));

export const unpublishProduct = (actor: CurrentUser, id: string) =>
  write((manager) => admin.unpublishProduct(manager, actor, id));

export const createCategory = (actor: CurrentUser, name: string) =>
  write((manager) => admin.createCategory(manager, actor, name));

export const getCategoryForAdmin = async (actor: CurrentUser, id: string) =>
  queries.category(await read(), actor, id);

/** Título e introdução da página da categoria (ADMIN, auditado). */
export const updateCategoryPage = (
  actor: CurrentUser,
  id: string,
  input: { heading: string; description: string },
) => write((manager) => admin.updateCategoryPage(manager, actor, id, input));

export const updateCatalogSettings = (
  actor: CurrentUser,
  settings: CatalogSettings,
) => write((manager) => admin.updateSettings(manager, actor, settings));
