import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import {
  createCategory,
  createProduct,
  getCatalogSettings,
  getProduct,
  getProductForAdmin,
  getShowcase,
  listCategories,
  listStoreCategories,
  listProductsForAdmin,
  parseSearchParams,
  publishProduct,
  searchProducts,
  unpublishProduct,
  updateCatalogSettings,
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
      imageUrl: "/adesivos/pizza.png",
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
    await updateProduct(admin, id, { ...input, description: "Feliz!" });
    await publishProduct(admin, id);

    expect((await getShowcase()).featured.map((p) => p.slug)).toEqual([
      "pizza-sorridente",
    ]);
    expect(
      (await searchProducts(parseSearchParams({ categoria: "comidas" }))).total,
    ).toBe(1);
    expect(await getProduct("pizza-sorridente")).toMatchObject({
      description: "Feliz!",
      imageUrl: "/adesivos/pizza.png",
      leadTime: "Produção em até 5 dias úteis",
    });
    expect(await listCategories()).toHaveLength(1);
    expect(await listStoreCategories()).toHaveLength(1);
    expect((await listProductsForAdmin(admin))[0].status).toBe("PUBLICADO");
    expect((await getProductForAdmin(admin, id))?.featured).toBe(true);

    await unpublishProduct(admin, id);
    expect(await getProduct("pizza-sorridente")).toBeNull();

    await updateCatalogSettings(admin, {
      productionDays: 7,
      newBadgeDays: 30,
      bestSellerCount: 8,
    });
    expect((await getCatalogSettings()).productionDays).toBe(7);
  });
});
