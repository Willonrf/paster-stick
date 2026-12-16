import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { giveReadyArt } from "../../../tests/support/artwork";
import {
  createCategory,
  createProduct,
  getCatalogSettings,
  getCategoryForAdmin,
  getStoreCategory,
  getProduct,
  getProductForAdmin,
  getVariantsBySku,
  getShowcase,
  listCategories,
  listProductsForFeed,
  listProductsForSitemap,
  listStoreCategories,
  listProductsForAdmin,
  parseSearchParams,
  publishProduct,
  searchProducts,
  unpublishProduct,
  updateCatalogSettings,
  updateCategoryPage,
  updateProduct,
} from ".";

// Exercita a API pública como o Next.js a usa: DataSource a partir do ambiente.
let db: DataSource;
const env = { ...process.env };
const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@exemplo.com",
  name: "Admin",
  roles: ["ADMIN"],
  twoFactorEnabled: true,
};

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

describe("API pública de catalog", () => {
  it("leva um produto do cadastro à vitrine e de volta", async () => {
    const category = await createCategory(admin, "Comidas");
    const input = {
      name: "Pizza Sorridente",
      description: "",
      categoryId: category.id,
      format: "QUADRADO" as const,
      featured: true,
      variants: [
        {
          size: "8x8" as const,
          material: "VINIL_BRILHO" as const,
          priceCents: 1190,
          active: true,
        },
      ],
    };
    const id = await createProduct(admin, input);
    await updateProduct(admin, id, {
      ...input,
      description: "Feliz!",
      format: "RETANGULAR_RETRATO",
    });
    // Publicar exige a arte com o arquivo de impressão (L7)
    await expect(publishProduct(admin, id)).rejects.toThrow(
      "Envie a arte do produto antes de publicar.",
    );
    const artworkId = await giveReadyArt(db, id);
    await db.query(
      `UPDATE artwork_submissions SET print_key = NULL WHERE artwork_id = $1`,
      [artworkId],
    );
    await expect(publishProduct(admin, id)).rejects.toThrow(
      "ainda está sendo gerado",
    );
    await db.query(
      `UPDATE artwork_submissions SET print_key = 'derivados/x.png' WHERE artwork_id = $1`,
      [artworkId],
    );
    await publishProduct(admin, id);

    expect((await getShowcase()).featured.map((p) => p.slug)).toEqual([
      "pizza-sorridente",
    ]);
    expect(
      (await searchProducts(parseSearchParams({ categoria: "comidas" }))).total,
    ).toBe(1);
    expect(await getProduct("pizza-sorridente")).toMatchObject({
      description: "Feliz!",
      imageUrl: null,
      format: "RETANGULAR_RETRATO",
      leadTime: "Produção em até 5 dias úteis",
    });
    expect(await listCategories()).toHaveLength(1);
    expect(await listStoreCategories()).toHaveLength(1);
    expect((await listProductsForAdmin(admin))[0].status).toBe("PUBLICADO");
    expect((await getProductForAdmin(admin, id))?.featured).toBe(true);
    expect(await getVariantsBySku(["PS-PIZZA-SORRIDENTE-8x8-VB"])).toEqual([
      expect.objectContaining({ format: "RETANGULAR_RETRATO", size: "8x8" }),
    ]);

    expect(await listProductsForSitemap()).toEqual([
      { slug: "pizza-sorridente", updatedAt: expect.any(Date) },
    ]);

    expect(await listProductsForFeed()).toEqual([
      expect.objectContaining({
        slug: "pizza-sorridente",
        categoryName: "Comidas",
        variants: [
          expect.objectContaining({ sku: "PS-PIZZA-SORRIDENTE-8x8-VB" }),
        ],
      }),
    ]);

    // página da categoria: título e introdução editados no /adm
    expect(await getStoreCategory("comidas")).toMatchObject({
      heading: null,
      description: "",
    });
    await updateCategoryPage(admin, category.id, {
      heading: " Adesivos de comida ",
      description: "Pizza, café e sushi.",
    });
    expect(await getStoreCategory("comidas")).toMatchObject({
      heading: "Adesivos de comida",
      description: "Pizza, café e sushi.",
    });
    expect((await getCategoryForAdmin(admin, category.id))?.name).toBe(
      "Comidas",
    );
    await expect(
      updateCategoryPage(admin, crypto.randomUUID(), {
        heading: "",
        description: "",
      }),
    ).rejects.toThrow("Categoria não encontrada.");

    await unpublishProduct(admin, id);
    expect(await getProduct("pizza-sorridente")).toBeNull();
    expect(await listProductsForSitemap()).toEqual([]);
    expect(await getStoreCategory("comidas")).toBeNull();

    await updateCatalogSettings(admin, {
      productionDays: 7,
      newBadgeDays: 30,
      bestSellerCount: 8,
    });
    expect((await getCatalogSettings()).productionDays).toBe(7);
  });
});
