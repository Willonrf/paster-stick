import type { EntityManager } from "typeorm";
import type { StickerFormat } from "@/shared/sticker-format";
import type {
  AdminProductRow,
  CatalogRepository,
  ProductDetailRow,
  ProductSummaryRow,
} from "../application/ports";
import type { Category } from "../domain/category";
import type { Product } from "../domain/product";
import type { SearchFilters, Sort } from "../domain/search";
import type { CatalogSettings } from "../domain/settings";
import { sortVariants, type Variant } from "../domain/variant";
import {
  CatalogSettingsSchema,
  CategorySchema,
  ProductSchema,
  VariantSchema,
  type CategoryRow,
} from "./catalog.schema";

interface SummarySqlRow {
  id: string;
  slug: string;
  name: string;
  image_url: string | null;
  category_name: string | null;
  price_from: number;
  published_at: Date | null;
  artist_id: string | null;
}

interface VariantSqlRow {
  size: Variant["size"];
  material: Variant["material"];
  sku: string;
  price_cents: number;
  active: boolean;
}

const toSummary = (row: SummarySqlRow): ProductSummaryRow => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  imageUrl: row.image_url,
  categoryName: row.category_name,
  priceFromCents: row.price_from,
  publishedAt: row.published_at,
  artistId: row.artist_id,
});

const toVariant = (row: VariantSqlRow): Variant => ({
  size: row.size,
  material: row.material,
  sku: row.sku,
  priceCents: row.price_cents,
  active: row.active,
});

const VARIANT_COLUMNS = "size, material, sku, price_cents, active";

/** Produto publicado com as variantes ativas; o preço é o menor entre elas. */
const SUMMARY_FROM = `
  SELECT p.id, p.slug, p.name, p.image_url, p.published_at, p.artist_id,
    c.name AS category_name, MIN(v.price_cents)::int AS price_from
  FROM products p
  JOIN product_variants v ON v.product_id = p.id AND v.active
  LEFT JOIN categories c ON c.id = p.category_id`;

/** `rank()` só é chamado (e o parâmetro só é enviado) na ordenação por vendas. */
const ORDER_BY: Record<Sort, (rank: () => string) => string> = {
  novidades: () => "published_at DESC, name ASC",
  "mais-vendidos": (rank) =>
    `array_position(${rank()}::uuid[], id) ASC NULLS LAST, published_at DESC`,
  "menor-preco": () => "price_from ASC, name ASC",
  "maior-preco": () => "price_from DESC, name ASC",
  nome: () => "name ASC",
};

/** Escapa curingas do ILIKE para a busca por texto livre. */
const likePattern = (text: string) =>
  `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;

const toCategory = (row: CategoryRow): Category => ({
  id: row.id,
  name: row.name,
  slug: row.slug,
  heading: row.heading,
  description: row.description,
});

/** Produtos publicados com as variantes ativas (página do produto, feed). */
async function publishedDetails(
  manager: EntityManager,
  where: string,
  params: unknown[],
  tail = "",
): Promise<ProductDetailRow[]> {
  const rows: (SummarySqlRow & {
    description: string;
    format: StickerFormat;
    category_slug: string | null;
  })[] = await manager.query(
    `SELECT * FROM (
       SELECT p.id, p.slug, p.name, p.image_url, p.published_at, p.artist_id, p.description, p.format,
         c.name AS category_name, c.slug AS category_slug,
         MIN(v.price_cents)::int AS price_from
       FROM products p
       JOIN product_variants v ON v.product_id = p.id AND v.active
       LEFT JOIN categories c ON c.id = p.category_id
       WHERE ${where} AND p.status = 'PUBLICADO'
       GROUP BY p.id, c.name, c.slug) s ${tail}`,
    params,
  );
  if (rows.length === 0) return [];
  const variants: (VariantSqlRow & { product_id: string })[] =
    await manager.query(
      `SELECT product_id, ${VARIANT_COLUMNS} FROM product_variants
       WHERE product_id = ANY($1) AND active`,
      [rows.map((r) => r.id)],
    );
  return rows.map((row) => ({
    ...toSummary(row),
    description: row.description,
    format: row.format,
    categorySlug: row.category_slug,
    variants: sortVariants(
      variants.filter((v) => v.product_id === row.id).map(toVariant),
    ),
  }));
}

export const typeormCatalogRepository: CatalogRepository = {
  async findProduct(manager, id) {
    const row = await manager.findOneBy(ProductSchema, { id });
    if (!row) return null;
    const variants: VariantSqlRow[] = await manager.query(
      `SELECT ${VARIANT_COLUMNS} FROM product_variants WHERE product_id = $1`,
      [id],
    );
    return {
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description,
      categoryId: row.categoryId,
      imageUrl: row.imageUrl,
      format: row.format,
      featured: row.featured,
      status: row.status,
      publishedAt: row.publishedAt,
      artistId: row.artistId,
      artworkId: row.artworkId,
      variants: sortVariants(variants.map(toVariant)),
    };
  },

  slugTaken: (manager, slug) => manager.existsBy(ProductSchema, { slug }),

  async insertProduct(manager, product) {
    const { variants, ...data } = product;
    const { identifiers } = await manager.insert(ProductSchema, data);
    const id = identifiers[0].id as string;
    if (variants.length) {
      await manager.insert(
        VariantSchema,
        variants.map((v) => ({ ...v, productId: id })),
      );
    }
    return id;
  },

  async updateProduct(manager, product: Product) {
    const { variants, id, ...data } = product;
    await manager.update(ProductSchema, { id }, data);
    // Variantes nunca são apagadas (pedidos vão referenciá-las): as que saíram
    // do formulário ficam inativas, com o último preço.
    await manager.query(
      `UPDATE product_variants SET active = false WHERE product_id = $1`,
      [id],
    );
    if (variants.length) {
      await manager
        .createQueryBuilder()
        .insert()
        .into(VariantSchema)
        .values(variants.map((v) => ({ ...v, productId: id })))
        .orUpdate(
          ["price_cents", "active", "sku"],
          ["product_id", "size", "material"],
        )
        .execute();
    }
  },

  async setArtwork(manager, id, artworkId, imageUrl) {
    await manager.update(ProductSchema, { id }, { artworkId, imageUrl });
  },

  categoryExists: (manager, id) => manager.existsBy(CategorySchema, { id }),

  categorySlugTaken: (manager, slug) =>
    manager.existsBy(CategorySchema, { slug }),

  async findCategory(manager, id) {
    const row = await manager.findOneBy(CategorySchema, { id });
    return row ? toCategory(row) : null;
  },

  async updateCategoryPage(manager, id, page) {
    await manager.update(CategorySchema, { id }, page);
  },

  async insertCategory(manager, category) {
    const { identifiers } = await manager.insert(CategorySchema, category);
    return { id: identifiers[0].id as string, ...category };
  },

  async getSettings(manager): Promise<CatalogSettings> {
    const row = await manager.findOneByOrFail(CatalogSettingsSchema, { id: 1 });
    return {
      productionDays: row.productionDays,
      newBadgeDays: row.newBadgeDays,
      bestSellerCount: row.bestSellerCount,
    };
  },

  async saveSettings(manager, settings) {
    await manager.update(CatalogSettingsSchema, { id: 1 }, settings);
  },

  listCategories: (manager, options): Promise<Category[]> =>
    manager.query(
      options?.inStore
        ? `SELECT c.id, c.name, c.slug, c.heading, c.description FROM categories c
           WHERE EXISTS (
             SELECT 1 FROM products p
             JOIN product_variants v ON v.product_id = p.id AND v.active
             WHERE p.category_id = c.id AND p.status = 'PUBLICADO')
           ORDER BY c.name ASC`
        : `SELECT id, name, slug, heading, description FROM categories
           ORDER BY name ASC`,
    ),

  async listPublished(manager, { featured, ids, artistId, limit }) {
    const params: unknown[] = [limit];
    const where = ["p.status = 'PUBLICADO'"];
    if (featured) where.push("p.featured");
    if (artistId) {
      params.push(artistId);
      where.push(`p.artist_id = $${params.length}`);
    }
    let order = "published_at DESC, name ASC";
    if (ids) {
      params.push(ids);
      const at = `$${params.length}::uuid[]`;
      where.push(`p.id = ANY(${at})`);
      order = `array_position(${at}, id)`;
    }
    const rows: SummarySqlRow[] = await manager.query(
      `SELECT * FROM (${SUMMARY_FROM}
         WHERE ${where.join(" AND ")}
         GROUP BY p.id, c.name) s
       ORDER BY ${order}
       LIMIT $1`,
      params,
    );
    return rows.map(toSummary);
  },

  async search(manager, filters: SearchFilters, rankedIds, pageSize) {
    const params: unknown[] = [];
    const bind = (value: unknown) => {
      params.push(value);
      return `$${params.length}`;
    };
    const where = ["p.status = 'PUBLICADO'"];
    if (filters.query) {
      const q = bind(likePattern(filters.query));
      where.push(`(p.name ILIKE ${q} OR p.description ILIKE ${q})`);
    }
    if (filters.category) where.push(`c.slug = ${bind(filters.category)}`);
    if (filters.material) where.push(`v.material = ${bind(filters.material)}`);
    if (filters.size) where.push(`v.size = ${bind(filters.size)}`);
    if (filters.minPriceCents !== undefined) {
      where.push(`v.price_cents >= ${bind(filters.minPriceCents)}`);
    }
    if (filters.maxPriceCents !== undefined) {
      where.push(`v.price_cents <= ${bind(filters.maxPriceCents)}`);
    }
    // O "a partir de" considera só as variantes que atendem aos filtros
    const matching = `${SUMMARY_FROM} WHERE ${where.join(" AND ")} GROUP BY p.id, c.name`;

    const [{ total }]: { total: number }[] = await manager.query(
      `SELECT COUNT(*)::int AS total FROM (${matching}) s`,
      params,
    );
    const order = ORDER_BY[filters.sort](() => bind([...rankedIds]));
    const limit = bind(pageSize);
    const offset = bind((filters.page - 1) * pageSize);
    const rows: SummarySqlRow[] = await manager.query(
      `SELECT * FROM (${matching}) s ORDER BY ${order} LIMIT ${limit} OFFSET ${offset}`,
      params,
    );
    return { rows: rows.map(toSummary), total };
  },

  async findPublishedBySlug(manager, slug): Promise<ProductDetailRow | null> {
    const [product] = await publishedDetails(manager, "p.slug = $1", [slug]);
    return product ?? null;
  },

  listPublishedDetails: (manager) =>
    publishedDetails(
      manager,
      "TRUE",
      [],
      "ORDER BY published_at DESC LIMIT 5000",
    ),

  async sitemapProducts(manager) {
    const rows: { slug: string; updated_at: Date }[] = await manager.query(
      `SELECT p.slug, p.updated_at FROM products p
         WHERE p.status = 'PUBLICADO'
           AND EXISTS (SELECT 1 FROM product_variants v
                       WHERE v.product_id = p.id AND v.active)
         ORDER BY p.published_at DESC`,
    );
    return rows.map((r) => ({ slug: r.slug, updatedAt: r.updated_at }));
  },

  async artistsInStore(manager) {
    const rows: { artist_id: string; products: number }[] = await manager.query(
      `SELECT p.artist_id, COUNT(*)::int AS products
         FROM products p
         WHERE p.status = 'PUBLICADO' AND p.artist_id IS NOT NULL
           AND EXISTS (SELECT 1 FROM product_variants v
                       WHERE v.product_id = p.id AND v.active)
         GROUP BY p.artist_id
         ORDER BY MAX(p.published_at) DESC`,
    );
    return rows.map((r) => ({ artistId: r.artist_id, products: r.products }));
  },

  async findByArtwork(manager, artworkId) {
    const row = await manager.findOneBy(ProductSchema, { artworkId });
    return row ? { id: row.id, slug: row.slug, status: row.status } : null;
  },

  async artistsOf(manager, productIds) {
    if (productIds.length === 0) return new Map();
    const rows: { id: string; artist_id: string }[] = await manager.query(
      `SELECT id, artist_id FROM products
       WHERE id = ANY($1) AND artist_id IS NOT NULL`,
      [productIds],
    );
    return new Map(rows.map((r) => [r.id, r.artist_id]));
  },

  async artworksBySku(manager, skus) {
    if (skus.length === 0) return new Map();
    const rows: { sku: string; artwork_id: string | null }[] =
      await manager.query(
        `SELECT v.sku, p.artwork_id FROM product_variants v
         JOIN products p ON p.id = v.product_id WHERE v.sku = ANY($1)`,
        [[...skus]],
      );
    return new Map(rows.map((r) => [r.sku, r.artwork_id]));
  },

  async findVariantsBySku(manager, skus) {
    if (skus.length === 0) return [];
    const rows: (VariantSqlRow & {
      product_id: string;
      slug: string;
      name: string;
      image_url: string | null;
      format: StickerFormat;
      available: boolean;
    })[] = await manager.query(
      `SELECT v.size, v.material, v.sku, v.price_cents, v.active,
         p.id AS product_id, p.slug, p.name, p.image_url, p.format,
         (v.active AND p.status = 'PUBLICADO') AS available
       FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE v.sku = ANY($1)`,
      [skus],
    );
    return rows.map((row) => ({
      sku: row.sku,
      productId: row.product_id,
      slug: row.slug,
      name: row.name,
      imageUrl: row.image_url,
      format: row.format,
      size: row.size,
      material: row.material,
      priceCents: row.price_cents,
      available: row.available,
    }));
  },

  async listForAdmin(manager): Promise<AdminProductRow[]> {
    const rows: {
      id: string;
      slug: string;
      name: string;
      status: AdminProductRow["status"];
      featured: boolean;
      updated_at: Date;
      category_name: string | null;
      active_variants: number;
      price_from: number | null;
    }[] = await manager.query(
      `SELECT p.id, p.slug, p.name, p.status, p.featured, p.updated_at,
         c.name AS category_name,
         COUNT(v.id) FILTER (WHERE v.active)::int AS active_variants,
         (MIN(v.price_cents) FILTER (WHERE v.active))::int AS price_from
       FROM products p
       LEFT JOIN product_variants v ON v.product_id = p.id
       LEFT JOIN categories c ON c.id = p.category_id
       GROUP BY p.id, c.name
       ORDER BY p.updated_at DESC`,
    );
    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      status: row.status,
      featured: row.featured,
      categoryName: row.category_name,
      activeVariants: row.active_variants,
      priceFromCents: row.price_from,
      updatedAt: row.updated_at,
    }));
  },
};
