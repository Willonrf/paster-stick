import { EntitySchema } from "typeorm";
import type { Material, Size } from "../domain/variant";
import type { ProductStatus } from "../domain/product";
import { FORMATS, type StickerFormat } from "@/shared/sticker-format";

export interface CategoryRow {
  id: string;
  name: string;
  slug: string;
  heading: string | null;
  description: string;
  createdAt: Date;
}

export interface ProductRow {
  id: string;
  slug: string;
  name: string;
  description: string;
  categoryId: string | null;
  imageUrl: string | null;
  format: StickerFormat;
  featured: boolean;
  status: ProductStatus;
  publishedAt: Date | null;
  artistId: string | null;
  artworkId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface VariantRow {
  id: string;
  productId: string;
  size: Size;
  material: Material;
  sku: string;
  priceCents: number;
  active: boolean;
}

export interface CatalogSettingsRow {
  id: number;
  productionDays: number;
  newBadgeDays: number;
  bestSellerCount: number;
  updatedAt: Date;
}

export const CategorySchema = new EntitySchema<CategoryRow>({
  name: "Category",
  tableName: "categories",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    name: { type: "text" },
    slug: { type: "text", unique: true },
    heading: { type: "text", nullable: true },
    description: { type: "text", default: "" },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
  },
});

export const ProductSchema = new EntitySchema<ProductRow>({
  name: "Product",
  tableName: "products",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    slug: { type: "text", unique: true },
    name: { type: "text" },
    description: { type: "text", default: "" },
    categoryId: { type: "uuid", name: "category_id", nullable: true },
    imageUrl: { type: "text", name: "image_url", nullable: true },
    // Formato (N6): os produtos anteriores são todos quadrados
    format: { type: "text", default: "QUADRADO" },
    featured: { type: "boolean", default: false },
    status: { type: "text", default: "RASCUNHO" },
    publishedAt: { type: "timestamptz", name: "published_at", nullable: true },
    // Referências a outros módulos (identity, curation): só o id
    artistId: { type: "uuid", name: "artist_id", nullable: true },
    artworkId: {
      type: "uuid",
      name: "artwork_id",
      nullable: true,
      unique: true,
    },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  relations: {
    // Relação dentro do próprio módulo: só para a chave estrangeira
    category: {
      type: "many-to-one",
      target: "Category",
      joinColumn: { name: "category_id" },
      onDelete: "RESTRICT",
    },
  } as never,
  checks: [
    {
      name: "CHK_products_status",
      expression: `"status" IN ('RASCUNHO', 'PUBLICADO', 'DESPUBLICADO')`,
    },
    {
      name: "CHK_products_format",
      expression: `"format" IN (${FORMATS.map((f) => `'${f}'`).join(", ")})`,
    },
  ],
  indices: [
    {
      name: "IDX_products_status_published",
      columns: ["status", "publishedAt"],
    },
    { name: "IDX_products_category", columns: ["categoryId"] },
  ],
});

export const VariantSchema = new EntitySchema<VariantRow>({
  name: "ProductVariant",
  tableName: "product_variants",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    productId: { type: "uuid", name: "product_id" },
    size: { type: "text" },
    material: { type: "text" },
    sku: { type: "text", unique: true },
    priceCents: { type: "integer", name: "price_cents" },
    active: { type: "boolean", default: true },
  },
  relations: {
    product: {
      type: "many-to-one",
      target: "Product",
      joinColumn: { name: "product_id" },
      onDelete: "RESTRICT",
    },
  } as never,
  uniques: [
    {
      name: "UQ_product_variants_product_size_material",
      columns: ["productId", "size", "material"],
    },
  ],
  checks: [
    {
      name: "CHK_product_variants_price",
      expression: `"price_cents" > 0`,
    },
    {
      name: "CHK_product_variants_size",
      expression: `"size" IN ('5x5', '8x8', '12x12')`,
    },
    {
      name: "CHK_product_variants_material",
      expression: `"material" IN ('VINIL_FOSCO', 'VINIL_BRILHO', 'HOLOGRAFICO')`,
    },
  ],
});

/** Linha única (id = 1) com as configurações do catálogo. */
export const CatalogSettingsSchema = new EntitySchema<CatalogSettingsRow>({
  name: "CatalogSettings",
  tableName: "catalog_settings",
  columns: {
    id: { type: "smallint", primary: true },
    productionDays: { type: "integer", name: "production_days" },
    newBadgeDays: { type: "integer", name: "new_badge_days" },
    bestSellerCount: { type: "integer", name: "best_seller_count" },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  checks: [{ name: "CHK_catalog_settings_single", expression: `"id" = 1` }],
});

export const catalogSchemas = [
  CategorySchema,
  ProductSchema,
  VariantSchema,
  CatalogSettingsSchema,
];
