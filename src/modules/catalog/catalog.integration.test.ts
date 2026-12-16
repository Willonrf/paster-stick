import type { DataSource, EntityManager } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { recordAuditLog } from "@/modules/audit";
import { outboxEventBus } from "@/shared/events";
import type { CurrentUser } from "@/modules/identity";
import { giveReadyArt } from "../../../tests/support/artwork";
import { openTestDatabase } from "../../../tests/support/database";
import { makeCatalogAdmin } from "./application/admin";
import { makeCatalogQueries } from "./application/queries";
import type { ProductInput } from "./domain/product";
import { parseSearchParams } from "./domain/search";
import type { VariantInput } from "./domain/variant";
import { typeormCatalogRepository as repository } from "./infra/catalog.repository";

const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@exemplo.com",
  name: "Admin",
  roles: ["ADMIN"],
  twoFactorEnabled: true,
};

let db: DataSource;
let now = new Date("2026-12-06T12:00:00Z");
let ranked: string[] = [];
let artworkReady = true;
const catalog = makeCatalogAdmin({
  repository,
  showcasePath: (id) => `/imagens/artes/${id}`,
  artworkReady: async () => artworkReady,
  recordAuditLog,
  events: outboxEventBus,
  now: () => now,
});
const queries = makeCatalogQueries({
  repository,
  ranking: { topProductIds: async () => ranked },
  now: () => now,
});

const tx = <T>(run: (manager: EntityManager) => Promise<T>) =>
  db.transaction(run);
const create = (input: ProductInput) =>
  tx<string>((m) => catalog.createProduct(m, admin, input));
/** Publica dando a arte pronta ao produto que ainda não tem (L7). */
async function publish(id: string) {
  const [{ artwork_id }] = await db.query(
    `SELECT artwork_id FROM products WHERE id = $1`,
    [id],
  );
  if (!artwork_id) await giveReadyArt(db, id);
  await tx<void>((m) => catalog.publishProduct(m, admin, id));
}
const search = (params: Record<string, string>) =>
  queries.search(db.manager, parseSearchParams(params));

const variant = (
  size: VariantInput["size"],
  material: VariantInput["material"],
  priceCents: number,
  active = true,
): VariantInput => ({ size, material, priceCents, active });

const input = (overrides: Partial<ProductInput> = {}): ProductInput => ({
  name: "Gato Astronauta",
  description: "Um gato flutuando no espaço.",
  categoryId: null,
  format: "QUADRADO",
  featured: false,
  variants: [variant("5x5", "VINIL_FOSCO", 790)],
  ...overrides,
});

beforeAll(async () => {
  db = await openTestDatabase();
});

afterAll(async () => {
  await db.destroy();
});

beforeEach(async () => {
  now = new Date("2026-12-06T12:00:00Z");
  ranked = [];
  await db.query(
    `TRUNCATE product_variants, products, categories RESTART IDENTITY CASCADE`,
  );
});

describe("cadastro no /adm", () => {
  it("cria produto em rascunho com slug único, SKUs e auditoria", async () => {
    const first = await create(input());
    const second = await create(input({ name: "Gato  Astronauta!" }));

    const a = await repository.findProduct(db.manager, first);
    const b = await repository.findProduct(db.manager, second);
    expect(a).toMatchObject({ slug: "gato-astronauta", status: "RASCUNHO" });
    expect(b?.slug).toBe("gato-astronauta-2");
    expect(b?.variants[0].sku).toBe("PS-GATO-ASTRONAUTA-2-5x5-VF");

    const [log] = await db.query(
      `SELECT actor_id, action, after FROM audit_logs WHERE entity_id = $1`,
      [first],
    );
    expect(log).toMatchObject({
      actor_id: "admin-1",
      action: "catalog.produto_criado",
      after: { name: "Gato Astronauta", status: "RASCUNHO" },
    });
  });

  it("recusa categoria inexistente e nome de categoria repetido", async () => {
    await expect(
      create(input({ categoryId: crypto.randomUUID() })),
    ).rejects.toThrow("Categoria não encontrada.");

    await tx((m) => catalog.createCategory(m, admin, "Animais"));
    await expect(
      tx((m) => catalog.createCategory(m, admin, " animais ")),
    ).rejects.toThrow("Já existe uma categoria com este nome.");
    expect(await queries.categories(db.manager)).toEqual([
      expect.objectContaining({ name: "Animais", slug: "animais" }),
    ]);
    // sem produto publicado, a loja não mostra a categoria
    expect(await queries.storeCategories(db.manager)).toEqual([]);
    expect((await queries.showcase(db.manager)).categories).toEqual([]);
  });

  it("variante retirada fica inativa com o último preço, e o SKU não muda", async () => {
    const id = await create(
      input({
        variants: [
          variant("5x5", "VINIL_FOSCO", 790),
          variant("8x8", "HOLOGRAFICO", 1490),
        ],
      }),
    );
    await tx((m) =>
      catalog.updateProduct(
        m,
        admin,
        id,
        input({
          name: "Gato Astronauta Renomeado",
          variants: [variant("5x5", "VINIL_FOSCO", 850)],
        }),
      ),
    );
    const product = await repository.findProduct(db.manager, id);
    expect(product?.slug).toBe("gato-astronauta");
    expect(product?.variants).toEqual([
      {
        size: "5x5",
        material: "VINIL_FOSCO",
        sku: "PS-GATO-ASTRONAUTA-5x5-VF",
        priceCents: 850,
        active: true,
      },
      {
        size: "8x8",
        material: "HOLOGRAFICO",
        sku: "PS-GATO-ASTRONAUTA-8x8-HO",
        priceCents: 1490,
        active: false,
      },
    ]);
  });

  it("só ADMIN com 2FA altera o catálogo, e nada é gravado quando recusa", async () => {
    const operator = { ...admin, roles: ["OPERADOR_PRODUCAO" as const] };
    const without2fa = { ...admin, twoFactorEnabled: false };
    const client = { ...admin, roles: ["CLIENTE" as const] };
    for (const actor of [operator, without2fa, client]) {
      await expect(
        tx((m) => catalog.createProduct(m, actor, input())),
      ).rejects.toThrow("Acesso negado");
      expect(() => queries.adminProducts(db.manager, actor)).toThrow(
        "Acesso negado",
      );
    }
    expect(await queries.adminProducts(db.manager, admin)).toEqual([]);
  });
});

describe("publicação e vitrine", () => {
  it("só publica com a arte e o arquivo de impressão prontos", async () => {
    const id = await create(input({ name: "Sem Arte" }));
    const direct = () => tx<void>((m) => catalog.publishProduct(m, admin, id));
    await expect(direct()).rejects.toThrow("Envie a arte do produto");
    await giveReadyArt(db, id);
    artworkReady = false;
    try {
      await expect(direct()).rejects.toThrow("ainda está sendo gerado");
    } finally {
      artworkReady = true;
    }
    await direct();
    expect((await repository.findProduct(db.manager, id))?.status).toBe(
      "PUBLICADO",
    );
  });

  it("rascunho e despublicado não aparecem; publicado aparece com selo Novo", async () => {
    const draft = await create(input({ name: "Rascunho" }));
    const live = await create(input({ name: "Publicado", featured: true }));
    await publish(live);

    let showcase = await queries.showcase(db.manager);
    expect(showcase.featured.map((p) => p.name)).toEqual(["Publicado"]);
    expect(showcase.newest).toEqual([
      expect.objectContaining({
        name: "Publicado",
        priceFromCents: 790,
        badges: ["NOVO"],
      }),
    ]);
    expect(showcase.bestSellers).toEqual([]);
    expect(await queries.productBySlug(db.manager, "rascunho")).toBeNull();
    void draft;

    // 30 dias depois, o selo Novo sai sozinho
    now = new Date("2027-01-06T12:00:00Z");
    showcase = await queries.showcase(db.manager);
    expect(showcase.newest[0].badges).toEqual([]);

    await tx((m) => catalog.unpublishProduct(m, admin, live));
    expect((await queries.showcase(db.manager)).newest).toEqual([]);
    const [log] = await db.query(
      `SELECT before, after FROM audit_logs
       WHERE entity_id = $1 AND action = 'catalog.produto_despublicado'`,
      [live],
    );
    expect(log).toEqual({
      before: { status: "PUBLICADO" },
      after: { status: "DESPUBLICADO" },
    });
  });

  it("página do produto traz só variantes ativas, categoria e prazo configurado", async () => {
    const category = await tx<{ id: string }>((m) =>
      catalog.createCategory(m, admin, "Espaço"),
    );
    const id = await create(
      input({
        categoryId: category.id,
        variants: [
          variant("12x12", "HOLOGRAFICO", 2490),
          variant("5x5", "VINIL_FOSCO", 790, false),
          variant("8x8", "VINIL_BRILHO", 1290),
        ],
      }),
    );
    await publish(id);
    await tx((m) =>
      catalog.updateSettings(m, admin, {
        productionDays: 3,
        newBadgeDays: 15,
        bestSellerCount: 4,
      }),
    );

    const product = await queries.productBySlug(db.manager, "gato-astronauta");
    expect(product).toMatchObject({
      name: "Gato Astronauta",
      description: "Um gato flutuando no espaço.",
      categoryName: "Espaço",
      categorySlug: "espaco",
      priceFromCents: 1290,
      leadTime: "Produção em até 3 dias úteis",
      badges: ["NOVO"],
    });
    expect(product?.variants.map((v) => v.sku)).toEqual([
      "PS-GATO-ASTRONAUTA-8x8-VB",
      "PS-GATO-ASTRONAUTA-12x12-HO",
    ]);
    expect(await queries.settings(db.manager)).toEqual({
      productionDays: 3,
      newBadgeDays: 15,
      bestSellerCount: 4,
    });
  });

  it("selo e seção Mais Vendido seguem o ranking de vendas", async () => {
    const a = await create(input({ name: "Alfa" }));
    const b = await create(input({ name: "Beta" }));
    await publish(a);
    await publish(b);
    now = new Date("2027-03-01T12:00:00Z"); // sem selo Novo
    ranked = [b];

    const showcase = await queries.showcase(db.manager);
    expect(showcase.bestSellers.map((p) => [p.name, p.badges])).toEqual([
      ["Beta", ["MAIS_VENDIDO"]],
    ]);
    const result = await search({ ordem: "mais-vendidos" });
    expect(result.items.map((p) => p.name)).toEqual(["Beta", "Alfa"]);
  });
});

describe("busca com filtros", () => {
  beforeEach(async () => {
    const animals = await tx<{ id: string }>((m) =>
      catalog.createCategory(m, admin, "Animais"),
    );
    const products: ProductInput[] = [
      input({
        name: "Gato Astronauta",
        categoryId: animals.id,
        variants: [
          variant("5x5", "VINIL_FOSCO", 790),
          variant("12x12", "HOLOGRAFICO", 2490),
        ],
      }),
      input({
        name: "Cachorro Skatista",
        description: "100% radical",
        categoryId: animals.id,
        variants: [variant("8x8", "VINIL_BRILHO", 1290)],
      }),
      input({
        name: "Planeta Feliz",
        variants: [
          variant("8x8", "HOLOGRAFICO", 1590),
          variant("5x5", "VINIL_BRILHO", 590, false),
        ],
      }),
    ];
    for (const [i, product] of products.entries()) {
      now = new Date(Date.UTC(2026, 11, 1 + i));
      await publish(await create(product));
    }
    now = new Date("2026-12-06T12:00:00Z");
  });

  const names = async (params: Record<string, string>) =>
    (await search(params)).items.map((p) => p.name);

  it("ordena por novidades por padrão e filtra por categoria e texto", async () => {
    expect(await names({})).toEqual([
      "Planeta Feliz",
      "Cachorro Skatista",
      "Gato Astronauta",
    ]);
    expect(await names({ categoria: "animais", ordem: "nome" })).toEqual([
      "Cachorro Skatista",
      "Gato Astronauta",
    ]);
    expect(await names({ busca: "ASTRO" })).toEqual(["Gato Astronauta"]);
    // curingas do ILIKE são texto comum
    expect(await names({ busca: "100%" })).toEqual(["Cachorro Skatista"]);
    expect(await names({ busca: "%" })).toEqual(["Cachorro Skatista"]);
  });

  it("filtra por material, tamanho e faixa de preço considerando só variantes ativas", async () => {
    expect(await names({ material: "HOLOGRAFICO", ordem: "nome" })).toEqual([
      "Gato Astronauta",
      "Planeta Feliz",
    ]);
    // a variante 5x5 do Planeta está inativa
    expect(await names({ tamanho: "5x5" })).toEqual(["Gato Astronauta"]);
    expect(await names({ preco_min: "10", preco_max: "16" })).toEqual([
      "Planeta Feliz",
      "Cachorro Skatista",
    ]);
  });

  it("o preço 'a partir de' respeita os filtros e ordena por preço", async () => {
    const holographic = await search({
      material: "HOLOGRAFICO",
      ordem: "menor-preco",
    });
    expect(holographic.items.map((p) => [p.name, p.priceFromCents])).toEqual([
      ["Planeta Feliz", 1590],
      ["Gato Astronauta", 2490],
    ]);
    expect(await names({ ordem: "maior-preco" })).toEqual([
      "Planeta Feliz",
      "Cachorro Skatista",
      "Gato Astronauta",
    ]);
  });

  it("pagina e informa o total", async () => {
    const first = await search({});
    expect(first).toMatchObject({ total: 3, page: 1, pageCount: 1 });
    const beyond = await search({ pagina: "5" });
    expect(beyond).toMatchObject({ items: [], total: 3, pageCount: 1 });
  });

  it("lista todos os produtos no /adm, inclusive rascunhos", async () => {
    await create(input({ name: "Ainda em rascunho" }));
    const rows = await queries.adminProducts(db.manager, admin);
    expect(rows).toHaveLength(4);
    expect(rows.find((r) => r.name === "Planeta Feliz")).toMatchObject({
      status: "PUBLICADO",
      categoryName: null,
      activeVariants: 1,
      priceFromCents: 1590,
    });
  });
});
