import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  createCategory,
  createProduct,
  publishProduct,
  unpublishProduct,
} from "@/modules/catalog";
import type { CurrentUser } from "@/modules/identity";
import {
  addQuantityTier,
  createCoupon,
  listCouponsForAdmin,
  listQuantityTiers,
  removeQuantityTier,
  setCouponActive,
} from "@/modules/pricing";
import {
  getShippingSettings,
  updateShippingSettings,
} from "@/modules/shipping";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { giveReadyArt } from "../../../tests/support/artwork";
import {
  addToCart,
  countCartItems,
  estimateShipping,
  getCart,
  purgeAbandonedCarts,
  selectCartShipping,
  setCartCoupon,
  setCartPostalCode,
  updateCartItem,
} from ".";

// Fluxo da Sprint 3 pelas APIs públicas, como o Next.js as usa.
let db: DataSource;
const env = { ...process.env };
const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@exemplo.com",
  name: "Admin",
  roles: ["ADMIN"],
  twoFactorEnabled: true,
};
const customer: CurrentUser = { ...admin, id: "cliente-1", roles: ["CLIENTE"] };
const anonymous = (cartId: string | null = null) => ({
  cartId,
  customerId: null,
});

const sku = (slug: string, size: string, material: string) =>
  `PS-${slug.toUpperCase()}-${size}-${material}`;
const PIZZA = sku("pizza", "8x8", "VB");
const PIZZA_HOLO = sku("pizza", "12x12", "HO");
let pizzaId: string;

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
  const category = await createCategory(admin, "Comidas");
  pizzaId = await createProduct(admin, {
    name: "Pizza",
    description: "",
    categoryId: category.id,
    format: "QUADRADO",
    featured: false,
    variants: [
      { size: "8x8", material: "VINIL_BRILHO", priceCents: 1000, active: true },
      {
        size: "12x12",
        material: "HOLOGRAFICO",
        priceCents: 2500,
        active: true,
      },
    ],
  });
  await giveReadyArt(db, pizzaId);
  await publishProduct(admin, pizzaId);
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

describe("descontos e frete no /adm", () => {
  it("gerencia faixas, cupons e frete só com ADMIN", async () => {
    expect(await listQuantityTiers()).toEqual([
      { minQuantity: 10, percentBps: 1000 },
      { minQuantity: 20, percentBps: 1500 },
    ]);
    await addQuantityTier(admin, { minQuantity: 50, percentBps: 2000 });
    await expect(
      addQuantityTier(admin, { minQuantity: 50, percentBps: 2500 }),
    ).rejects.toThrow("Já existe");
    await removeQuantityTier(admin, 50);
    await expect(removeQuantityTier(admin, 50)).rejects.toThrow(
      "não encontrada",
    );
    await expect(
      addQuantityTier(customer, { minQuantity: 5, percentBps: 500 }),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });

    await expect(getShippingSettings()).resolves.toEqual({
      originPostalCode: null,
      freeShippingMinCents: null,
    });
    await updateShippingSettings(admin, {
      originPostalCode: "38742272",
      freeShippingMinCents: 15000,
    });
    await expect(
      updateShippingSettings(customer, {
        originPostalCode: null,
        freeShippingMinCents: null,
      }),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });

    const coupon = await createCoupon(admin, {
      code: " arte10 ",
      kind: "PERCENTUAL",
      value: 1000,
      startsAt: null,
      endsAt: null,
      maxUses: 1,
      maxUsesPerCustomer: null,
      minSubtotalCents: null,
      combinable: true,
    });
    expect(coupon.code).toBe("ARTE10");
    await expect(
      createCoupon(admin, { ...coupon, code: "ARTE10" }),
    ).rejects.toThrow("já existe");
    const [listed] = await listCouponsForAdmin(admin);
    expect(listed).toMatchObject({ code: "ARTE10", active: true, uses: 0 });
    await setCouponActive(admin, coupon.id, false);
    await setCouponActive(admin, coupon.id, true);
    await expect(listCouponsForAdmin(customer)).rejects.toMatchObject({
      name: "AccessDeniedError",
    });
    const actions: { action: string }[] = await db.query(
      `SELECT action FROM audit_logs WHERE action LIKE 'pricing.%' OR action LIKE 'shipping.%'`,
    );
    expect(actions.map((a) => a.action)).toEqual(
      expect.arrayContaining([
        "pricing.faixa_criada",
        "pricing.faixa_removida",
        "pricing.cupom_criado",
        "pricing.cupom_desativado",
        "pricing.cupom_ativado",
        "shipping.configuracoes_alteradas",
      ]),
    );
  });
});

describe("carrinho", () => {
  it("monta o carrinho anônimo com desconto, cupom e frete calculados no servidor", async () => {
    const cartId = await addToCart(anonymous(), PIZZA, 8);
    expect(await addToCart(anonymous(cartId), PIZZA, 2)).toBe(cartId);
    expect(await countCartItems(anonymous(cartId))).toBe(10);

    let cart = await getCart(anonymous(cartId));
    expect(cart.items).toMatchObject([
      { sku: PIZZA, name: "Pizza", quantity: 10, lineTotalCents: 10000 },
    ]);
    expect(cart.pricing.price).toMatchObject({
      subtotalCents: 10000,
      quantityDiscount: { percentBps: 1000, amountCents: 1000 },
      totalCents: 9000,
    });
    expect(cart.pricing.nextTier).toMatchObject({
      minQuantity: 20,
      missing: 10,
    });

    await setCartCoupon(anonymous(cartId), "ARTE10");
    await setCartPostalCode(anonymous(cartId), "96020360");
    cart = await getCart(anonymous(cartId));
    expect(cart.pricing.coupon).toEqual({ code: "ARTE10", applied: true });
    if (!cart.shipping || !("selected" in cart.shipping))
      throw new Error("sem frete");
    expect(cart.shipping.options.map((o) => o.service)).toEqual([
      "PAC",
      "SEDEX",
    ]);
    expect(cart.shipping.selected.service).toBe("PAC");
    // 10.000 − 1.000 (10 un.) − 900 (cupom) = 8.100; faltam 69,00 para o frete grátis
    expect(cart.shipping.missingForFreeCents).toBe(15000 - 8100);
    const pac = cart.shipping.selected.priceCents;
    expect(cart.pricing.price.totalCents).toBe(8100 + pac);

    await selectCartShipping(anonymous(cartId), "SEDEX");
    cart = await getCart(anonymous(cartId));
    if (!cart.shipping || !("selected" in cart.shipping))
      throw new Error("sem frete");
    expect(cart.shipping.selected.service).toBe("SEDEX");
    expect(cart.pricing.price.shippingCents).toBe(
      cart.shipping.selected.priceCents,
    );

    // Frete grátis no mais barato ao atingir R$ 150 em itens
    await updateCartItem(anonymous(cartId), PIZZA_HOLO, 6);
    cart = await getCart(anonymous(cartId));
    if (!cart.shipping || !("options" in cart.shipping))
      throw new Error("sem frete");
    expect(cart.shipping.options[0]).toMatchObject({
      service: "PAC",
      priceCents: 0,
      free: true,
    });
    expect(cart.shipping.missingForFreeCents).toBeNull();
  });

  it("explica cupom inválido sem quebrar o carrinho", async () => {
    const cartId = await addToCart(anonymous(), PIZZA, 1);
    await setCartCoupon(anonymous(cartId), "NAOEXISTE");
    await setCartPostalCode(anonymous(cartId), "00000001");
    const cart = await getCart(anonymous(cartId));
    expect(cart.pricing.coupon).toEqual({
      code: "NAOEXISTE",
      applied: false,
      reason: "Cupom não encontrado.",
    });
    expect(cart.pricing.price.itemsTotalCents).toBe(1000);
    expect(cart.shipping).toMatchObject({ postalCode: "00000001" });
  });

  it("mescla o carrinho anônimo ao da conta no login", async () => {
    const account = await addToCart(
      { cartId: null, customerId: customer.id },
      PIZZA,
      3,
    );
    const anon = await addToCart(anonymous(), PIZZA, 2);
    await addToCart(anonymous(anon), PIZZA_HOLO, 1);
    await setCartPostalCode(anonymous(anon), "01001000");

    const owner = { cartId: anon, customerId: customer.id };
    const cart = await getCart(owner);
    expect(cart.id).toBe(account);
    expect(cart.items.map((i) => [i.sku, i.quantity])).toEqual([
      [PIZZA, 5],
      [PIZZA_HOLO, 1],
    ]);
    expect(cart.shipping).toMatchObject({ postalCode: "01001000" });
    // O anônimo deixa de existir; mesclar de novo não duplica
    expect((await getCart(owner)).quantity).toBe(6);
    // Sem login, o cookie com o id da conta não abre o carrinho dela
    expect((await getCart(anonymous(account))).items).toEqual([]);
  });

  it("conta sem carrinho adota o anônimo", async () => {
    const anon = await addToCart(anonymous(), PIZZA, 4);
    const owner = { cartId: anon, customerId: "cliente-2" };
    expect((await getCart(owner)).id).toBe(anon);
    expect(
      await countCartItems({ cartId: null, customerId: "cliente-2" }),
    ).toBe(4);
  });

  it("recusa variante indisponível e tira do preço o que saiu da loja", async () => {
    await expect(addToCart(anonymous(), "PS-NADA-8x8-VB", 1)).rejects.toThrow(
      "não está disponível",
    );
    await expect(addToCart(anonymous(), PIZZA, 1000)).rejects.toThrow("999");
    await expect(
      estimateShipping({
        sku: "PS-NADA-8x8-VB",
        quantity: 1,
        postalCode: "01001000",
      }),
    ).rejects.toThrow("não está disponível");
    expect(
      await estimateShipping({
        sku: PIZZA,
        quantity: 1,
        postalCode: "01001000",
      }),
    ).toMatchObject({ ok: true, postalCode: "01001000" });

    const cartId = await addToCart(anonymous(), PIZZA, 2);
    await unpublishProduct(admin, pizzaId);
    const cart = await getCart(anonymous(cartId));
    expect(cart.items).toEqual([]);
    expect(cart.unavailable).toMatchObject([{ sku: PIZZA, quantity: 2 }]);
    expect(cart.pricing.price.totalCents).toBe(0);
    await expect(
      updateCartItem(anonymous(cartId), PIZZA_HOLO, 1),
    ).rejects.toThrow("não está disponível");
    // Remover continua possível
    await updateCartItem(anonymous(cartId), PIZZA, 0);
    expect((await getCart(anonymous(cartId))).unavailable).toEqual([]);
    await publishProduct(admin, pizzaId);
  });

  it("ignora cookie adulterado e conta limite de uso do cupom", async () => {
    expect((await getCart(anonymous("nao-e-uuid"))).id).toBeNull();
    const [coupon] = await listCouponsForAdmin(admin);
    await db.query(
      `INSERT INTO coupon_redemptions (coupon_id, customer_id, order_id) VALUES ($1, 'x', gen_random_uuid())`,
      [coupon.id],
    );
    const cartId = await addToCart(anonymous(), PIZZA, 1);
    await setCartCoupon(anonymous(cartId), "ARTE10");
    expect((await getCart(anonymous(cartId))).pricing.coupon).toMatchObject({
      applied: false,
      reason: "Este cupom atingiu o limite de usos.",
    });
  });
});

describe("retenção do carrinho", () => {
  it("apaga só o carrinho anônimo parado há mais de 60 dias", async () => {
    const stale = await addToCart(anonymous(), PIZZA, 1);
    const recent = await addToCart(anonymous(), PIZZA, 1);
    const owned = await addToCart(
      { cartId: null, customerId: "cliente-retencao" },
      PIZZA,
      1,
    );
    await db.query(
      `UPDATE carts SET updated_at = now() - interval '61 days' WHERE id = ANY($1)`,
      [[stale, owned]],
    );
    expect(await purgeAbandonedCarts()).toBeGreaterThanOrEqual(1);
    const left = (
      await db.query(`SELECT id FROM carts WHERE id = ANY($1)`, [
        [stale, recent, owned],
      ])
    ).map((row: { id: string }) => row.id);
    expect(left.sort()).toEqual([recent, owned].sort());
    // Os itens saíram junto (cascata)
    expect(
      await db.query(`SELECT 1 FROM cart_items WHERE cart_id = $1`, [stale]),
    ).toEqual([]);
  });
});
