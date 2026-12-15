import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import { badgesFor, bestSellerWindowStart, type Badge } from "../domain/badges";
import type { Category } from "../domain/category";
import { PAGE_SIZE, type SearchFilters } from "../domain/search";
import { formatLeadTime, type CatalogSettings } from "../domain/settings";
import type {
  CatalogRepository,
  ProductDetailRow,
  ProductSummaryRow,
  SalesRanking,
} from "./ports";

export interface ProductSummary extends ProductSummaryRow {
  badges: Badge[];
}

export interface ProductDetail extends ProductDetailRow {
  badges: Badge[];
  /** Texto do prazo de produção (N9), igual no produto, carrinho e e-mail. */
  leadTime: string;
}

export interface Showcase {
  featured: ProductSummary[];
  newest: ProductSummary[];
  bestSellers: ProductSummary[];
  categories: Category[];
}

export interface SearchResult {
  items: ProductSummary[];
  total: number;
  page: number;
  pageCount: number;
}

const SHOWCASE_SIZE = 8;

/** Consultas públicas do catálogo (vitrine, busca, produto) e do /adm. */
export function makeCatalogQueries(deps: {
  repository: CatalogRepository;
  ranking: SalesRanking;
  now?: () => Date;
}) {
  const { repository, ranking } = deps;
  const clock = deps.now ?? (() => new Date());

  async function context(manager: EntityManager) {
    const now = clock();
    const settings = await repository.getSettings(manager);
    const rankedIds = await ranking.topProductIds(
      bestSellerWindowStart(now),
      settings.bestSellerCount,
    );
    return { now, settings, rankedIds };
  }

  const withBadges =
    (ctx: { now: Date; settings: CatalogSettings; rankedIds: string[] }) =>
    <T extends ProductSummaryRow>(row: T): T & { badges: Badge[] } => ({
      ...row,
      badges: badgesFor(row, {
        now: ctx.now,
        newDays: ctx.settings.newBadgeDays,
        bestSellerIds: new Set(ctx.rankedIds),
      }),
    });

  return {
    async showcase(manager: EntityManager): Promise<Showcase> {
      const ctx = await context(manager);
      const badge = withBadges(ctx);
      const [featured, newest, bestSellers, categories] = await Promise.all([
        repository.listPublished(manager, {
          featured: true,
          limit: SHOWCASE_SIZE,
        }),
        repository.listPublished(manager, { limit: SHOWCASE_SIZE }),
        ctx.rankedIds.length
          ? repository.listPublished(manager, {
              ids: ctx.rankedIds,
              limit: SHOWCASE_SIZE,
            })
          : Promise.resolve([]),
        repository.listCategories(manager, { inStore: true }),
      ]);
      return {
        featured: featured.map(badge),
        newest: newest.map(badge),
        bestSellers: bestSellers.map(badge),
        categories,
      };
    },

    async search(
      manager: EntityManager,
      filters: SearchFilters,
    ): Promise<SearchResult> {
      const ctx = await context(manager);
      const { rows, total } = await repository.search(
        manager,
        filters,
        ctx.rankedIds,
        PAGE_SIZE,
      );
      return {
        items: rows.map(withBadges(ctx)),
        total,
        page: filters.page,
        pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
      };
    },

    /** Produtos à venda de um artista (página "Artistas Parceiros"). */
    async byArtist(
      manager: EntityManager,
      artistId: string,
    ): Promise<ProductSummary[]> {
      const ctx = await context(manager);
      const rows = await repository.listPublished(manager, {
        artistId,
        limit: 200,
      });
      return rows.map(withBadges(ctx));
    },

    /** Produtos à venda com variantes, para o feed de compras. */
    feedProducts: (manager: EntityManager) =>
      repository.listPublishedDetails(manager),

    /** Produtos à venda para o sitemap. */
    sitemapProducts: (manager: EntityManager) =>
      repository.sitemapProducts(manager),

    /** Artistas com produto à venda e quantos produtos cada um tem. */
    artistsInStore: (manager: EntityManager) =>
      repository.artistsInStore(manager),

    /** Variantes pelo SKU, com preço atual (carrinho). */
    variantsBySku: (manager: EntityManager, skus: readonly string[]) =>
      repository.findVariantsBySku(manager, [...new Set(skus)]),

    async productBySlug(
      manager: EntityManager,
      slug: string,
    ): Promise<ProductDetail | null> {
      const row = await repository.findPublishedBySlug(manager, slug);
      if (!row) return null;
      const ctx = await context(manager);
      return {
        ...withBadges(ctx)(row),
        leadTime: formatLeadTime(ctx.settings.productionDays),
      };
    },

    /** Todas as categorias (para o /adm). */
    categories: (manager: EntityManager) => repository.listCategories(manager),

    /** Categoria com produto publicado, pelo slug (página da categoria); ou null. */
    async storeCategory(manager: EntityManager, slug: string) {
      const categories = await repository.listCategories(manager, {
        inStore: true,
      });
      return categories.find((c) => c.slug === slug) ?? null;
    },

    /** Categoria pelo id (edição no /adm). */
    category(manager: EntityManager, actor: CurrentUser, id: string) {
      authorize(actor, ["ADMIN"]);
      return repository.findCategory(manager, id);
    },

    /** Categorias com produto publicado (filtros e atalhos da loja). */
    storeCategories: (manager: EntityManager) =>
      repository.listCategories(manager, { inStore: true }),

    settings: (manager: EntityManager) => repository.getSettings(manager),

    adminProducts(manager: EntityManager, actor: CurrentUser) {
      authorize(actor, ["ADMIN"]);
      return repository.listForAdmin(manager);
    },

    adminProduct(manager: EntityManager, actor: CurrentUser, id: string) {
      authorize(actor, ["ADMIN"]);
      return repository.findProduct(manager, id);
    },
  };
}

export type CatalogQueries = ReturnType<typeof makeCatalogQueries>;
