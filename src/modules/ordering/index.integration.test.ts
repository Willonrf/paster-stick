import { createHmac, randomBytes, randomUUID } from "node:crypto";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  addToCart,
  cartHandlers,
  getCart,
  setCartCoupon,
  setCartPostalCode,
} from "@/modules/cart";
import { createProduct, publishProduct } from "@/modules/catalog";
import type { CurrentUser } from "@/modules/identity";
import { notificationHandlers } from "@/modules/notification";
import {
  handlePaymentWebhook,
  listOrderPayments,
  payWithCard,
  payWithPix,
  paymentHandlers,
  simulatePixPaid,
} from "@/modules/payment";
import { createCoupon, pricingHandlers } from "@/modules/pricing";
import {
  advancePrintJob,
  countPrintQueue,
  failPrintJob,
  getProductionBoard,
  listOrderPrintJobs,
  productionHandlers,
} from "@/modules/production";
import {
  buyShippingLabel,
  getOrderShipment,
  markOrderShipped,
  updateSender,
  updateShippingSettings,
} from "@/modules/shipping";
import { dispatchBatch, outboxEventBus } from "@/shared/events";
import { createMemoryMailer } from "@/shared/mail";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { giveReadyArt } from "../../../tests/support/artwork";
import {
  MAX_SAVED_ADDRESSES,
  addSavedAddress,
  listSavedAddresses,
  makeSavedAddressDefault,
  removeSavedAddress,
  updateSavedAddress,
  cancelOrderByCustomer,
  cancelOrderByStaff,
  countOrdersByStatus,
  expireOverdueOrders,
  getCustomerOrder,
  getLastBuyerContact,
  reencryptBuyerDocuments,
  getOrderForAdmin,
  getSalesSummary,
  hasOpenOrders,
  listOrdersForAdmin,
  registerInvoice,
  listCustomerOrders,
  markOrderDelivered,
  orderingHandlers,
  placeOrder,
  topSellingProductIds,
  type ShippingAddress,
} from ".";
import { accessKeyCheckDigit } from "./domain/invoice";
import { typeormOrderRepository } from "./infra/order.repository";

// Fluxo da Sprint 4 pelas APIs públicas, com o gateway simulado e o worker
// (dispatchBatch) rodando os handlers de verdade.
let db: DataSource;
const env = { ...process.env };
const mailer = createMemoryMailer();
const SECRET = "segredo-do-webhook";

const user = (id: string, roles: CurrentUser["roles"] = ["CLIENTE"]) => ({
  id,
  email: `${id}@exemplo.com`,
  name: "Ana Clara",
  roles,
  twoFactorEnabled: true,
  authenticatedAt: new Date(),
});
const admin = user("admin", ["ADMIN"]);
const SKU = "PS-PIPOCA-8x8-VB";
let productId: string;

/** CPF válido e celular com DDD, em formato de tela (o pedido normaliza). */
const buyer = { document: "529.982.247-25", phone: "(11) 91234-5678" };

const address: ShippingAddress = {
  recipient: "Ana Clara",
  postalCode: "96020360",
  street: "Rua XV de Novembro",
  number: "100",
  complement: null,
  district: "Centro",
  city: "Pelotas",
  state: "RS",
};

const handlers = () => [
  ...cartHandlers(),
  ...notificationHandlers({ mailer, siteUrl: "https://loja.exemplo" }),
  ...orderingHandlers(),
  ...paymentHandlers(),
  ...pricingHandlers(),
  ...productionHandlers(),
];

/** Roda o worker até a fila esvaziar; devolve as falhas. */
async function drain() {
  let failed = 0;
  for (;;) {
    const result = await dispatchBatch({
      dataSource: db,
      handlers: handlers(),
    });
    failed += result.failed + result.deadLettered;
    if (result.claimed === 0 || result.processed === 0) return failed;
  }
}

/** Carrinho com 10 adesivos, CEP e (opcional) cupom, pronto para o checkout. */
async function readyCart(customer: CurrentUser, coupon?: string) {
  const owner = { cartId: null, customerId: customer.id };
  const cartId = await addToCart(owner, SKU, 10);
  await setCartPostalCode(owner, address.postalCode);
  if (coupon) await setCartCoupon(owner, coupon);
  const cart = await getCart(owner);
  return { cartId, totalCents: cart.pricing.price.totalCents, cart };
}

async function checkout(customer: CurrentUser, coupon?: string) {
  const { cartId, totalCents } = await readyCart(customer, coupon);
  return placeOrder({
    customer,
    cartId,
    address,
    buyer,
    paymentMethod: "PIX",
    expectedTotalCents: totalCents,
    checkoutKey: randomUUID(),
  });
}

const sentTo = (email: string) =>
  mailer.sent.filter((m) => m.to === email).map((m) => m.subject);

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
  process.env.PAYMENT_GATEWAY = "simulado";
  process.env.MP_WEBHOOK_SECRET = SECRET;
  productId = await createProduct(admin, {
    name: "Pipoca",
    description: "",
    categoryId: null,
    format: "REDONDO",
    featured: false,
    variants: [
      { size: "8x8", material: "VINIL_BRILHO", priceCents: 1000, active: true },
    ],
  });
  await giveReadyArt(db, productId);
  await publishProduct(admin, productId);
  await updateShippingSettings(admin, {
    originPostalCode: "01310100",
    freeShippingMinCents: null,
  });
  await createCoupon(admin, {
    code: "PIPOCA5",
    kind: "FIXO",
    value: 500,
    startsAt: null,
    endsAt: null,
    maxUses: null,
    maxUsesPerCustomer: 1,
    minSubtotalCents: null,
    combinable: true,
  });
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

describe("compra com Pix", () => {
  const ana = user("ana");

  it("cria o pedido com snapshot, gera o Pix e chega a PAGO com e-mails", async () => {
    const { cart } = await readyCart(ana, "pipoca5");
    // 10 × R$ 10 − 10% (R$ 10) − cupom R$ 5 + PAC
    expect(cart.pricing.price).toMatchObject({
      subtotalCents: 10000,
      discountCents: 1500,
    });
    const order = await placeOrder({
      customer: ana,
      cartId: null,
      address,
      buyer,
      paymentMethod: "PIX",
      expectedTotalCents: cart.pricing.price.totalCents,
      checkoutKey: randomUUID(),
    });
    expect(order).toMatchObject({
      status: "CRIADO",
      customerEmail: "ana@exemplo.com",
      subtotalCents: 10000,
      discountCents: 1500,
      couponCode: "PIPOCA5",
      shippingService: "PAC",
      totalCents: cart.pricing.price.totalCents,
    });
    expect(order.number).toBeGreaterThanOrEqual(1001);
    // CPF e celular só com os dígitos; o CPF fica cifrado no banco
    expect(order.buyer).toEqual({
      document: "52998224725",
      phone: "11912345678",
    });
    const [stored] = await db.query(
      `SELECT buyer_document_enc, buyer_phone FROM orders WHERE id = $1`,
      [order.id],
    );
    expect(stored.buyer_phone).toBe("11912345678");
    expect(stored.buyer_document_enc).not.toContain("52998224725");
    expect(await getLastBuyerContact(ana)).toEqual(order.buyer);
    expect(order.items).toEqual([
      expect.objectContaining({
        sku: SKU,
        productId,
        productName: "Pipoca",
        format: "REDONDO",
        unitPriceCents: 1000,
        quantity: 10,
        discountCents: 1500,
        totalCents: 8500,
      }),
    ]);
    // Carrinho esvaziado e sem o cupom
    const after = await getCart({ cartId: null, customerId: ana.id });
    expect(after.items).toEqual([]);
    expect(after.pricing.coupon).toBeNull();

    const pix = await payWithPix(ana, order.id);
    expect(pix).toMatchObject({
      method: "PIX",
      status: "PENDENTE",
      amountCents: order.totalCents,
      expiresAt: order.expiresAt,
    });
    expect(pix.pixCode).toContain("br.gov.bcb.pix");
    expect((await payWithPix(ana, order.id)).id).toBe(pix.id);

    expect(await drain()).toBe(0);
    expect((await getCustomerOrder(ana, order.id))?.status).toBe(
      "AGUARDANDO_PAGAMENTO",
    );

    await simulatePixPaid(ana, order.id);
    expect(await drain()).toBe(0);
    const paid = await getCustomerOrder(ana, order.id);
    expect(paid).toMatchObject({ status: "PAGO", paymentId: pix.id });
    expect(paid?.paidAt).toBeInstanceOf(Date);
    expect(paid?.timeline.slice(0, 3).map((s) => s.state)).toEqual([
      "done",
      "done",
      "current",
    ]);
    expect(sentTo(ana.email)).toEqual([
      `Pedido #${order.number}: recebemos seu pedido`,
      `Pedido #${order.number}: pagamento confirmado`,
    ]);
    // pedido.pago → uso do cupom gravado; o limite por cliente passa a valer
    const redemptions = await db.query(
      `SELECT customer_id FROM coupon_redemptions WHERE order_id = $1`,
      [order.id],
    );
    expect(redemptions).toEqual([{ customer_id: ana.id }]);
    const again = await readyCart(ana, "PIPOCA5");
    expect(again.cart.pricing.coupon).toMatchObject({ applied: false });
    expect(await topSellingProductIds(new Date(0), 5)).toEqual([productId]);
    expect(await listCustomerOrders(ana)).toEqual([
      expect.objectContaining({ id: order.id, status: "PAGO", quantity: 10 }),
    ]);
    await expect(payWithPix(ana, order.id)).rejects.toThrow(
      "não aceita mais pagamento",
    );
  });

  it("webhook assinado consulta a API e é idempotente", async () => {
    const order = await checkout(ana);
    const pix = await payWithPix(ana, order.id);
    await simulatePixPaid(ana, order.id);
    const ts = String(Date.now());
    const sign = (id: string) =>
      createHmac("sha256", SECRET)
        .update(`id:${id};request-id:req-1;ts:${ts};`)
        .digest("hex");
    const call = (signature: string) =>
      handlePaymentWebhook({
        url: `https://loja.exemplo/api/webhooks/payment?data.id=${pix.providerPaymentId}&type=order`,
        headers: new Headers({
          "x-signature": `ts=${ts},v1=${signature}`,
          "x-request-id": "req-1",
        }),
        body: { type: "order", data: { id: pix.providerPaymentId } },
      });
    expect(await call(sign("1"))).toBe(401);
    const before = await db.query(
      `SELECT count(*)::int AS n FROM outbox_events`,
    );
    // O Mercado Pago assina o id alfanumérico em minúsculas
    const id = pix.providerPaymentId.toLowerCase();
    expect(await call(sign(id))).toBe(200);
    expect(await call(sign(id))).toBe(200);
    const after = await db.query(
      `SELECT count(*)::int AS n FROM outbox_events`,
    );
    expect(after[0].n).toBe(before[0].n);
    expect(await drain()).toBe(0);
    expect((await getCustomerOrder(ana, order.id))?.status).toBe("PAGO");
  });
});

describe("compra com cartão", () => {
  const bia = user("bia");
  const card = (token: string) => ({
    token,
    paymentMethodId: "visa",
    issuerId: null,
    installments: 2,
    payerEmail: bia.email,
    identification: null,
  });

  it("cartão recusado avisa o cliente; outro cartão aprova", async () => {
    const order = await checkout(bia);
    const rejected = await payWithCard(
      bia,
      order.id,
      card("simulado-recusado"),
    );
    expect(rejected).toMatchObject({ status: "RECUSADO", installments: 2 });
    expect(await drain()).toBe(0);
    expect((await getCustomerOrder(bia, order.id))?.status).toBe(
      "AGUARDANDO_PAGAMENTO",
    );
    expect(sentTo(bia.email)).toContain(
      `Pedido #${order.number}: pagamento não aprovado`,
    );
    await expect(
      payWithCard(bia, order.id, { ...card("x".repeat(10)), installments: 4 }),
    ).rejects.toThrow("até 3 vezes");
    const debit = {
      ...card("simulado-aprovado"),
      paymentMethodId: "debvisa",
      paymentTypeId: "debit_card",
    };
    await expect(payWithCard(bia, order.id, debit)).rejects.toThrow(
      "débito é só à vista",
    );
    await payWithCard(bia, order.id, { ...debit, installments: 1 });
    expect(await drain()).toBe(0);
    expect((await getCustomerOrder(bia, order.id))?.status).toBe("PAGO");
    expect(
      (await listOrderPayments(bia, order.id)).map((p) => p.status),
    ).toEqual(["APROVADO", "RECUSADO"]);
    expect((await listOrderPayments(bia, order.id))[0].installments).toBe(1);
  });
});

describe("pagamento em dobro e teste de cartões", () => {
  const card = (customer: CurrentUser, token: string) => ({
    token,
    paymentMethodId: "visa",
    issuerId: null,
    installments: 1,
    payerEmail: customer.email,
    identification: null,
  });

  it("cartão aprovado cancela o Pix pendente do pedido", async () => {
    const gil = user("gil");
    const order = await checkout(gil);
    const pix = await payWithPix(gil, order.id);
    await payWithCard(gil, order.id, card(gil, "simulado-aprovado"));
    expect(await drain()).toBe(0);
    expect((await getCustomerOrder(gil, order.id))?.status).toBe("PAGO");
    const payments = await listOrderPayments(gil, order.id);
    expect(payments.find((p) => p.id === pix.id)?.status).toBe("CANCELADO");
    // O QR Code não vale mais: não há como pagar o pedido duas vezes
    await expect(simulatePixPaid(gil, order.id)).rejects.toThrow(
      "Não há Pix pendente",
    );
  });

  it("limita as tentativas com cartão por pedido e por cliente na hora", async () => {
    const hugo = user("hugo");
    const first = await checkout(hugo);
    for (let i = 0; i < 5; i++) {
      await payWithCard(hugo, first.id, card(hugo, `simulado-recusado-${i}`));
    }
    await expect(
      payWithCard(hugo, first.id, card(hugo, "simulado-aprovado")),
    ).rejects.toThrow("Limite de tentativas com cartão neste pedido");
    const second = await checkout(hugo);
    for (let i = 0; i < 5; i++) {
      await payWithCard(hugo, second.id, card(hugo, `outro-recusado-${i}`));
    }
    const third = await checkout(hugo);
    await expect(
      payWithCard(hugo, third.id, card(hugo, "simulado-aprovado")),
    ).rejects.toThrow("Muitas tentativas com cartão na última hora");
    // O Pix continua disponível
    expect((await payWithPix(hugo, third.id)).status).toBe("PENDENTE");
    expect(await drain()).toBe(0);
  });

  it("valor aprovado diferente do total do pedido vai para a dead letter", async () => {
    const iara = user("iara");
    const order = await checkout(iara);
    const pix = await payWithPix(iara, order.id);
    expect(await drain()).toBe(0);
    await db.query(`UPDATE payments SET amount_cents = 1 WHERE id = $1`, [
      pix.id,
    ]);
    await simulatePixPaid(iara, order.id);
    expect(await drain()).toBe(1);
    expect((await getCustomerOrder(iara, order.id))?.status).toBe(
      "AGUARDANDO_PAGAMENTO",
    );
    const [row] = await db.query(
      `SELECT last_error FROM outbox_events WHERE type = 'pagamento.aprovado' AND aggregate_id = $1`,
      [pix.id],
    );
    expect(row.last_error).toContain("não confere com o total");
  });
});

describe("regras do checkout", () => {
  const caio = user("caio");

  it("recusa carrinho vazio, total desatualizado e CEP diferente do frete", async () => {
    await expect(
      placeOrder({
        customer: user("sem-carrinho"),
        cartId: null,
        address,
        buyer,
        paymentMethod: "PIX",
        expectedTotalCents: 0,
        checkoutKey: randomUUID(),
      }),
    ).rejects.toThrow("carrinho está vazio");
    await expect(
      placeOrder({
        customer: user("cpf-errado"),
        cartId: null,
        address,
        buyer: { ...buyer, document: "529.982.247-24" },
        paymentMethod: "PIX",
        expectedTotalCents: 0,
        checkoutKey: randomUUID(),
      }),
    ).rejects.toThrow("CPF inválido");
    await expect(
      placeOrder({
        customer: user("fone-errado"),
        cartId: null,
        address,
        buyer: { ...buyer, phone: "1234" },
        paymentMethod: "PIX",
        expectedTotalCents: 0,
        checkoutKey: randomUUID(),
      }),
    ).rejects.toThrow("Telefone inválido");
    const { cartId, totalCents } = await readyCart(caio);
    const base = {
      customer: caio,
      cartId,
      address,
      buyer,
      paymentMethod: "PIX" as const,
      checkoutKey: randomUUID(),
    };
    await expect(
      placeOrder({ ...base, expectedTotalCents: totalCents - 1 }),
    ).rejects.toThrow("O total do pedido mudou");
    await expect(
      placeOrder({
        ...base,
        address: { ...address, postalCode: "01310100" },
        expectedTotalCents: totalCents,
      }),
    ).rejects.toThrow("CEP do endereço é diferente");
    await setCartPostalCode({ cartId: null, customerId: caio.id }, null);
    await expect(
      placeOrder({ ...base, expectedTotalCents: totalCents }),
    ).rejects.toThrow("Calcule o frete");
    await expect(
      placeOrder({ ...base, customer: null as never, expectedTotalCents: 0 }),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });
  });
});

describe("idempotência do checkout", () => {
  it("o mesmo envio repetido devolve o pedido já criado", async () => {
    const lia = user("lia");
    const { cartId, totalCents } = await readyCart(lia);
    const input = {
      customer: lia,
      cartId,
      address,
      buyer,
      paymentMethod: "PIX" as const,
      expectedTotalCents: totalCents,
      checkoutKey: randomUUID(),
    };
    const first = await placeOrder(input);
    // O carrinho já foi esvaziado: sem a chave, o reenvio daria "carrinho vazio"
    expect((await placeOrder(input)).id).toBe(first.id);
    expect(await listCustomerOrders(lia)).toHaveLength(1);
    // Chave de outro cliente não abre o pedido dele
    await expect(
      placeOrder({ ...input, customer: user("outra") }),
    ).rejects.toThrow("carrinho está vazio");
    await expect(
      placeOrder({ ...input, checkoutKey: "nao-e-uuid" }),
    ).rejects.toThrow("Recarregue a página");
  });

  it("envios simultâneos com a mesma chave criam um pedido só", async () => {
    const mel = user("mel");
    const { cartId, totalCents } = await readyCart(mel);
    const input = {
      customer: mel,
      cartId,
      address,
      buyer,
      paymentMethod: "PIX" as const,
      expectedTotalCents: totalCents,
      checkoutKey: randomUUID(),
    };
    const orders = await Promise.all(
      Array.from({ length: 10 }, () => placeOrder(input)),
    );
    expect(new Set(orders.map((o) => o.id)).size).toBe(1);
    expect(await listCustomerOrders(mel)).toHaveLength(1);
    const events = await db.query(
      `SELECT count(*)::int AS n FROM outbox_events WHERE type = 'pedido.criado' AND aggregate_id = $1`,
      [orders[0].id],
    );
    expect(events[0].n).toBe(1);
  });
});

describe("autorização (IDOR)", () => {
  it("cliente não vê nem paga o pedido de outro", async () => {
    const dono = user("dono");
    const intruso = user("intruso");
    const order = await checkout(dono);
    expect(await getCustomerOrder(intruso, order.id)).toBeNull();
    expect(await getCustomerOrder(intruso, "nao-e-uuid")).toBeNull();
    expect(await listCustomerOrders(intruso)).toEqual([]);
    expect(await listOrderPayments(intruso, order.id)).toEqual([]);
    await expect(payWithPix(intruso, order.id)).rejects.toThrow(
      "Pedido não encontrado.",
    );
    await expect(simulatePixPaid(intruso, order.id)).rejects.toThrow(
      "Não há Pix pendente",
    );
    await expect(
      getCustomerOrder(null as never, order.id),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });
  });
});

describe("expiração", () => {
  // drain() conta falhas da fila inteira: o evento recusado de propósito no
  // teste do valor pode voltar depois do backoff. Aqui vale o estado do pedido.
  it("expira o pedido sem pagamento e manda para a dead letter um Pix pago depois", async () => {
    const duda = user("duda");
    const order = await checkout(duda);
    await payWithPix(duda, order.id);
    await drain();
    expect((await getCustomerOrder(duda, order.id))?.status).toBe(
      "AGUARDANDO_PAGAMENTO",
    );
    // Prazo vencido há mais que a folga
    await db.query(
      `UPDATE orders SET expires_at = now() - interval '10 minutes' WHERE id = $1`,
      [order.id],
    );
    expect(await expireOverdueOrders()).toBe(1);
    expect(await expireOverdueOrders()).toBe(0);
    const expired = await getCustomerOrder(duda, order.id);
    expect(expired?.status).toBe("EXPIRADO");
    expect(expired?.timeline.map((s) => s.status)).toEqual([
      "CRIADO",
      "AGUARDANDO_PAGAMENTO",
      "EXPIRADO",
    ]);
    await drain();
    expect(sentTo(duda.email)).toContain(
      `Pedido #${order.number}: pedido expirado`,
    );
    await simulatePixPaid(duda, order.id);
    // ≥ 1: o evento recusado de propósito no teste do valor pode ser
    // tentado de novo aqui, depois do backoff
    expect(await drain()).toBeGreaterThanOrEqual(1);
    const [row] = await db.query(
      `SELECT last_error FROM outbox_events WHERE type = 'pagamento.aprovado' AND processed_at IS NULL`,
    );
    expect(row.last_error).toContain("reembolse");
  });
});

describe("concorrência otimista", () => {
  it("recusa gravar um pedido com versão desatualizada", async () => {
    const order = await checkout(user("eva"));
    const stale = { ...order, status: "CANCELADO" as const };
    expect(await typeormOrderRepository.update(db.manager, order)).toBe(true);
    expect(await typeormOrderRepository.update(db.manager, stale)).toBe(false);
  });
});

describe("operação no /adm", () => {
  const operador = user("operador", ["OPERADOR_PRODUCAO"]);
  /** Chave de NF-e válida (modelo 55) para o número `n`. */
  const nfe = (n: number) => {
    const first43 = `43261212345678000195550010${String(n).padStart(8, "0")}112345678`;
    return { number: String(n), key: first43 + accessKeyCheckDigit(first43) };
  };

  async function paidOrder(customer: CurrentUser) {
    const order = await checkout(customer);
    await payWithPix(customer, order.id);
    await simulatePixPaid(customer, order.id);
    // Sem contar falhas: eventos recusados de propósito nos testes acima
    // voltam a ser tentados depois do backoff
    await drain();
    const paid = (await getOrderForAdmin(admin, order.id))!;
    expect(paid.status).toBe("PAGO");
    return paid;
  }

  it("lista com busca por número, cliente e status", async () => {
    const fabi = user("fabi");
    const order = await paidOrder(fabi);
    const byNumber = await listOrdersForAdmin(operador, {
      status: null,
      query: `#${order.number}`,
      page: 1,
    });
    expect(byNumber.rows.map((r) => r.id)).toEqual([order.id]);
    expect(byNumber.rows[0]).toMatchObject({
      customerEmail: fabi.email,
      quantity: 10,
      paymentMethod: "PIX",
    });
    const byEmail = await listOrdersForAdmin(admin, {
      status: "PAGO",
      query: "FABI@",
      page: 1,
    });
    expect(byEmail.total).toBe(1);
    expect(byEmail.byStatus.PAGO).toBe(1);
    // % e _ na busca são literais, não curingas
    expect(
      (await listOrdersForAdmin(admin, { status: null, query: "%", page: 1 }))
        .total,
    ).toBe(0);
    const all = await listOrdersForAdmin(admin, {
      status: null,
      query: "",
      page: 1,
    });
    expect(all.total).toBe(
      Object.values(all.byStatus).reduce((a, b) => a + (b ?? 0), 0),
    );
  });

  it("registra a NF-e: PAGO → FATURADO com evento, auditoria e e-mail", async () => {
    const gabi = user("gabi");
    const order = await paidOrder(gabi);
    const invoice = nfe(order.number);
    await expect(
      registerInvoice(admin, {
        orderId: order.id,
        version: order.version,
        ...invoice,
        number: String(order.number + 1),
      }),
    ).rejects.toThrow("não confere com a chave");
    await expect(
      registerInvoice(admin, {
        orderId: order.id,
        version: order.version - 1,
        ...invoice,
      }),
    ).rejects.toMatchObject({ name: "OrderConflictError" });

    const invoiced = await registerInvoice(admin, {
      orderId: order.id,
      version: order.version,
      ...invoice,
    });
    expect(invoiced).toMatchObject({
      status: "FATURADO",
      invoice: { number: invoice.number, key: invoice.key },
    });
    const detail = await getOrderForAdmin(operador, order.id);
    expect(detail?.history.at(-1)).toMatchObject({
      from: "PAGO",
      to: "FATURADO",
      actorId: admin.id,
      reason: `NF-e nº ${invoice.number}`,
    });
    const [event] = await db.query(
      `SELECT version, payload FROM outbox_events WHERE type = 'pedido.faturado' AND aggregate_id = $1`,
      [order.id],
    );
    // v2: o item leva o formato do produto (N6)
    expect(event.version).toBe(2);
    expect(event.payload).toMatchObject({
      orderId: order.id,
      invoiceNumber: invoice.number,
      items: [
        expect.objectContaining({ sku: SKU, quantity: 10, format: "REDONDO" }),
      ],
    });
    const [audit] = await db.query(
      `SELECT actor_id, after FROM audit_logs WHERE action = 'ordering.nota_fiscal_registrada' AND entity_id = $1`,
      [order.id],
    );
    expect(audit).toMatchObject({
      actor_id: admin.id,
      after: { status: "FATURADO", invoiceKey: invoice.key },
    });
    await drain();
    expect(sentTo(gabi.email)).toContain(
      `Pedido #${order.number}: nota fiscal emitida`,
    );
    // Não fatura duas vezes nem reaproveita a mesma nota em outro pedido
    await expect(
      registerInvoice(admin, {
        orderId: order.id,
        version: invoiced.version,
        ...invoice,
      }),
    ).rejects.toThrow("Só pedidos com pagamento confirmado");
    const other = await paidOrder(gabi);
    await expect(
      registerInvoice(admin, {
        orderId: other.id,
        version: other.version,
        number: invoice.number,
        key: invoice.key,
      }),
    ).rejects.toThrow("já está registrada em outro pedido");
  });

  it("só a equipe vê; só o ADMIN fatura", async () => {
    const hana = user("hana");
    const order = await paidOrder(hana);
    const filters = { status: null, query: "", page: 1 };
    await expect(listOrdersForAdmin(hana, filters)).rejects.toMatchObject({
      name: "AccessDeniedError",
    });
    await expect(getOrderForAdmin(hana, order.id)).rejects.toMatchObject({
      name: "AccessDeniedError",
    });
    const semDoisFatores = { ...admin, twoFactorEnabled: false };
    await expect(
      getOrderForAdmin(semDoisFatores, order.id),
    ).rejects.toMatchObject({ reason: "two-factor" });
    await expect(
      registerInvoice(operador, {
        orderId: order.id,
        version: order.version,
        ...nfe(order.number),
      }),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });
    expect(await getOrderForAdmin(admin, "nao-e-uuid")).toBeNull();
  });
});

describe("produção", () => {
  const operador = user("operador-producao", ["OPERADOR_PRODUCAO"]);
  const nfe = (n: number) => {
    const first43 = `43261212345678000195550010${String(n).padStart(8, "0")}112345678`;
    return { number: String(n), key: first43 + accessKeyCheckDigit(first43) };
  };

  /** Pedido pago e faturado, com os print_jobs criados pelo worker. */
  async function invoicedOrder(customer: CurrentUser) {
    const order = await checkout(customer);
    await payWithPix(customer, order.id);
    await simulatePixPaid(customer, order.id);
    await drain();
    const paid = (await getOrderForAdmin(admin, order.id))!;
    await registerInvoice(admin, {
      orderId: order.id,
      version: paid.version,
      ...nfe(order.number),
    });
    await drain();
    return order;
  }

  const status = async (id: string) =>
    (await getOrderForAdmin(admin, id))?.status;

  it("pedido.faturado cria um trabalho por item, de forma idempotente", async () => {
    const order = await invoicedOrder(user("ivo"));
    const jobs = await listOrderPrintJobs(operador, order.id);
    expect(jobs).toEqual([
      expect.objectContaining({
        orderNumber: order.number,
        sku: SKU,
        quantity: 10,
        stage: "NA_FILA",
        format: "REDONDO",
        size: "8x8",
        material: "VINIL_BRILHO",
      }),
    ]);
    // Reentrega do evento (at-least-once) não duplica
    await db.query(
      `DELETE FROM processed_events WHERE handler = 'production.criar_impressoes'`,
    );
    await db.query(
      `UPDATE outbox_events SET processed_at = NULL, available_at = now() - interval '1 minute' WHERE type = 'pedido.faturado' AND aggregate_id = $1`,
      [order.id],
    );
    await drain();
    const [redelivered] = await db.query(
      `SELECT processed_at, last_error FROM outbox_events WHERE type = 'pedido.faturado' AND aggregate_id = $1`,
      [order.id],
    );
    expect(redelivered).toMatchObject({
      processed_at: expect.any(Date),
      last_error: null,
    });
    expect(await listOrderPrintJobs(operador, order.id)).toHaveLength(1);
  });

  it("percorre as etapas: EM_PRODUCAO no início, PRONTO_PARA_ENVIO na conclusão", async () => {
    const juca = user("juca");
    const order = await invoicedOrder(juca);
    let [job] = await listOrderPrintJobs(operador, order.id);
    const move = async (to: Parameters<typeof advancePrintJob>[1]["to"]) => {
      job = await advancePrintJob(operador, {
        jobId: job.id,
        version: job.version,
        to,
      });
      await drain();
    };

    await move("IMPRIMINDO");
    expect(await status(order.id)).toBe("EM_PRODUCAO");
    // Falha: volta para a fila com motivo, sem mexer no pedido
    job = await failPrintJob(operador, {
      jobId: job.id,
      version: job.version,
      reason: "Cor fora do padrão",
    });
    expect(job).toMatchObject({
      stage: "NA_FILA",
      failureCount: 1,
      lastFailureReason: "Cor fora do padrão",
    });
    await expect(
      advancePrintJob(operador, {
        jobId: job.id,
        version: job.version - 1,
        to: "IMPRIMINDO",
      }),
    ).rejects.toThrow("movido por outra pessoa");
    await expect(
      advancePrintJob(operador, {
        jobId: job.id,
        version: job.version,
        to: "CONFERENCIA",
      }),
    ).rejects.toThrow("recarregue o quadro");

    await move("IMPRIMINDO");
    await move("CORTE_E_ACABAMENTO");
    await move("CONFERENCIA");
    expect(await status(order.id)).toBe("EM_PRODUCAO");
    await move("CONCLUIDO");
    expect(await status(order.id)).toBe("PRONTO_PARA_ENVIO");
    expect(job.completedAt).toBeInstanceOf(Date);

    const history = await db.query(
      `SELECT from_stage, to_stage, reason FROM print_job_history WHERE print_job_id = $1 ORDER BY at, id`,
      [job.id],
    );
    expect(history).toContainEqual({
      from_stage: "IMPRIMINDO",
      to_stage: "FALHA",
      reason: "Cor fora do padrão",
    });
    const audits = await db.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1`,
      [job.id],
    );
    expect(audits).toHaveLength(6);
    expect(sentTo(juca.email)).toEqual(
      expect.arrayContaining([
        `Pedido #${order.number}: seu pedido está em produção`,
        `Pedido #${order.number}: pedido pronto para envio`,
      ]),
    );
  });

  it("quadro filtra por material e tamanho; só a equipe acessa", async () => {
    const order = await invoicedOrder(user("kika"));
    const filtered = await getProductionBoard(operador, {
      material: "VINIL_BRILHO",
      size: "8x8",
    });
    expect(
      filtered.find((c) => c.stage === "NA_FILA")?.jobs.map((j) => j.orderId),
    ).toContain(order.id);
    const other = await getProductionBoard(admin, {
      material: "HOLOGRAFICO",
      size: null,
    });
    expect(other.flatMap((c) => c.jobs)).toEqual([]);

    const [job] = await listOrderPrintJobs(admin, order.id);
    const cliente = user("kika");
    await expect(
      getProductionBoard(cliente, { material: null, size: null }),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });
    await expect(
      advancePrintJob(cliente, {
        jobId: job.id,
        version: job.version,
        to: "IMPRIMINDO",
      }),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });
    await expect(
      failPrintJob(user("artista", ["ARTISTA"]), {
        jobId: job.id,
        version: job.version,
        reason: "teste",
      }),
    ).rejects.toMatchObject({ name: "AccessDeniedError" });
  });

  it("painel do /adm: vendas, ticket médio, pedidos por status e fila", async () => {
    const since = new Date(Date.now() - 86_400_000);
    const [sales, statuses, queue] = await Promise.all([
      getSalesSummary(admin, since),
      countOrdersByStatus(admin),
      countPrintQueue(admin),
    ]);
    const order = await invoicedOrder(user("paula"));
    const after = await getSalesSummary(admin, since);
    expect(after.orders).toBe(sales.orders + 1);
    expect(after.revenueCents).toBe(sales.revenueCents + order.totalCents);
    expect(after.items).toBe(sales.items + 10);
    expect(after.averageTicketCents).toBe(
      Math.round(after.revenueCents / after.orders),
    );
    // Fora do período não conta
    expect(await getSalesSummary(admin, new Date(Date.now() + 60_000))).toEqual(
      { revenueCents: 0, orders: 0, items: 0, averageTicketCents: 0 },
    );
    expect((await countOrdersByStatus(operador)).FATURADO).toBe(
      (statuses.FATURADO ?? 0) + 1,
    );
    expect((await countPrintQueue(operador)).NA_FILA).toBe(
      (queue.NA_FILA ?? 0) + 1,
    );
    // Vendas são só do ADMIN; a equipe de produção vê pedidos e fila
    await expect(getSalesSummary(operador, since)).rejects.toMatchObject({
      name: "AccessDeniedError",
    });
    await expect(countPrintQueue(user("cliente"))).rejects.toMatchObject({
      name: "AccessDeniedError",
    });
  });
});

describe("expedição", () => {
  const operador = user("operador-expedicao", ["OPERADOR_PRODUCAO"]);
  const CPF = "529.982.247-25";
  const nfe = (n: number) => {
    const first43 = `43261212345678000195550020${String(n).padStart(8, "0")}112345678`;
    return { number: String(n), key: first43 + accessKeyCheckDigit(first43) };
  };

  /** Pedido faturado e com a produção concluída: PRONTO_PARA_ENVIO. */
  async function readyOrder(customer: CurrentUser) {
    const order = await checkout(customer);
    await payWithPix(customer, order.id);
    await simulatePixPaid(customer, order.id);
    await drain();
    const paid = (await getOrderForAdmin(admin, order.id))!;
    await registerInvoice(admin, {
      orderId: order.id,
      version: paid.version,
      ...nfe(order.number),
    });
    await drain();
    let [job] = await listOrderPrintJobs(operador, order.id);
    for (const to of [
      "IMPRIMINDO",
      "CORTE_E_ACABAMENTO",
      "CONFERENCIA",
      "CONCLUIDO",
    ] as const) {
      job = await advancePrintJob(operador, {
        jobId: job.id,
        version: job.version,
        to,
      });
      await drain();
    }
    return order;
  }

  const current = async (id: string) => (await getOrderForAdmin(admin, id))!;

  beforeAll(async () => {
    await updateSender(admin, {
      name: "Paster Stick",
      companyDocument: "11.222.333/0001-81",
      stateRegister: null,
      phone: "(11) 91234-5678",
      email: "envios@exemplo.com",
      street: "Av. Paulista",
      number: "1000",
      complement: null,
      district: "Bela Vista",
      city: "São Paulo",
      state: "SP",
    });
  });

  it("compra a etiqueta, envia com o rastreio e confirma a entrega", async () => {
    const lia = user("lia");
    const order = await readyOrder(lia);
    const label = await buyShippingLabel(admin, {
      orderId: order.id,
      recipientDocument: CPF,
      recipientPhone: "",
    });
    expect(label).toMatchObject({
      provider: "simulado",
      status: "ETIQUETA_GERADA",
      priceCents: 1234,
      labelUrl: expect.stringMatching(/^https:/),
    });
    // Repetir a compra não paga de novo
    const again = await buyShippingLabel(admin, {
      orderId: order.id,
      recipientDocument: CPF,
      recipientPhone: "",
    });
    expect(again.providerShipmentId).toBe(label.providerShipmentId);

    // Sem digitar o código, vale o rastreio da transportadora
    const code = await markOrderShipped(operador, {
      orderId: order.id,
      trackingCode: "",
    });
    expect(code).toMatch(/^SM\d{9}BR$/);
    await drain();
    const shipped = await current(order.id);
    expect(shipped).toMatchObject({ status: "ENVIADO", trackingCode: code });
    await expect(
      markOrderShipped(operador, { orderId: order.id, trackingCode: code }),
    ).rejects.toThrow("prontos para envio");

    // pedido.enviado reentregue não muda nada
    await db.query(
      `DELETE FROM processed_events WHERE handler = 'ordering.pedido_enviado'`,
    );
    await db.query(
      `UPDATE outbox_events SET processed_at = NULL, available_at = now() - interval '1 minute' WHERE type = 'pedido.enviado' AND aggregate_id = $1`,
      [order.id],
    );
    await drain();
    const [redelivered] = await db.query(
      `SELECT processed_at, last_error FROM outbox_events WHERE type = 'pedido.enviado' AND aggregate_id = $1`,
      [order.id],
    );
    expect(redelivered).toMatchObject({
      processed_at: expect.any(Date),
      last_error: null,
    });
    expect((await current(order.id)).version).toBe(shipped.version);

    await expect(
      markOrderDelivered(operador, {
        orderId: order.id,
        version: shipped.version - 1,
      }),
    ).rejects.toThrow();
    await markOrderDelivered(operador, {
      orderId: order.id,
      version: shipped.version,
    });
    await drain();
    expect((await current(order.id)).status).toBe("ENTREGUE");
    await expect(
      markOrderDelivered(operador, {
        orderId: order.id,
        version: shipped.version + 1,
      }),
    ).rejects.toThrow("Só pedidos enviados");

    const emails = mailer.sent.filter((m) => m.to === lia.email);
    const shippedEmail = emails.find(
      (m) => m.subject === `Pedido #${order.number}: pedido enviado`,
    );
    expect(shippedEmail?.text).toContain(`Código de rastreio: ${code}`);
    expect(sentTo(lia.email)).toContain(
      `Pedido #${order.number}: pedido entregue`,
    );
    expect(
      sentTo(lia.email).filter((s) => s.endsWith("pedido enviado")),
    ).toHaveLength(1);
    const audits = await db.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1`,
      [order.id],
    );
    expect(audits.map((a: { action: string }) => a.action)).toEqual(
      expect.arrayContaining([
        "shipping.etiqueta_comprada",
        "shipping.pedido_enviado",
        "ordering.entrega_confirmada",
      ]),
    );
  });

  it("etiqueta comprada fora: rastreio digitado e obrigatório", async () => {
    const order = await readyOrder(user("mel"));
    await expect(
      markOrderShipped(operador, { orderId: order.id, trackingCode: "" }),
    ).rejects.toThrow("Informe o código de rastreio");
    await expect(
      markOrderShipped(operador, { orderId: order.id, trackingCode: "123" }),
    ).rejects.toThrow("Código de rastreio inválido");
    // Dois cliques ao mesmo tempo: um só envio
    const results = await Promise.allSettled([
      markOrderShipped(operador, {
        orderId: order.id,
        trackingCode: "ab 123456789 br",
      }),
      markOrderShipped(operador, {
        orderId: order.id,
        trackingCode: "AB123456789BR",
      }),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await drain();
    expect(await current(order.id)).toMatchObject({
      status: "ENVIADO",
      trackingCode: "AB123456789BR",
    });
    expect(await getOrderShipment(operador, order.id)).toMatchObject({
      provider: "manual",
      status: "ENVIADA",
      trackingCode: "AB123456789BR",
    });
    const events = await db.query(
      `SELECT 1 FROM outbox_events WHERE type = 'pedido.enviado' AND aggregate_id = $1`,
      [order.id],
    );
    expect(events).toHaveLength(1);
  });

  it("só pedido pronto, com CPF válido; etiqueta só pelo ADMIN", async () => {
    const nina = user("nina");
    const paid = await checkout(nina);
    await expect(
      buyShippingLabel(admin, {
        orderId: paid.id,
        recipientDocument: CPF,
        recipientPhone: "",
      }),
    ).rejects.toThrow("prontos para envio");
    await expect(
      markOrderShipped(admin, { orderId: randomUUID(), trackingCode: "" }),
    ).rejects.toThrow("Pedido não encontrado");

    const order = await readyOrder(nina);
    await expect(
      buyShippingLabel(admin, {
        orderId: order.id,
        recipientDocument: "111.111.111-11",
        recipientPhone: "",
      }),
    ).rejects.toThrow("CPF do destinatário inválido");
    await expect(
      buyShippingLabel(admin, {
        orderId: order.id,
        recipientDocument: CPF,
        recipientPhone: "123",
      }),
    ).rejects.toThrow("Telefone do destinatário");
    await expect(
      buyShippingLabel(operador, {
        orderId: order.id,
        recipientDocument: CPF,
        recipientPhone: "",
      }),
    ).rejects.toThrow();
    await expect(
      markOrderShipped(nina, {
        orderId: order.id,
        trackingCode: "AB123456789BR",
      }),
    ).rejects.toThrow();
    await expect(getOrderShipment(nina, order.id)).rejects.toThrow();
    await expect(
      markOrderDelivered(nina, { orderId: order.id, version: 1 }),
    ).rejects.toThrow();
    expect(await getOrderShipment(operador, "x")).toBeNull();
  });
});

describe("cancelamento e reembolso (saga de compensação)", () => {
  const operador = user("operador-cancelamento", ["OPERADOR_PRODUCAO"]);
  const nfe = (n: number) => {
    const first43 = `43261212345678000195550010${String(n).padStart(8, "0")}112345678`;
    return { number: String(n), key: first43 + accessKeyCheckDigit(first43) };
  };
  const current = async (id: string) => (await getOrderForAdmin(admin, id))!;
  const paymentStatuses = async (customer: CurrentUser, id: string) =>
    (await listOrderPayments(customer, id)).map((p) => p.status);

  async function paidOrder(customer: CurrentUser, coupon?: string) {
    const order = await checkout(customer, coupon);
    await payWithPix(customer, order.id);
    await simulatePixPaid(customer, order.id);
    await drain();
    return current(order.id);
  }

  async function invoiced(customer: CurrentUser, coupon?: string) {
    const paid = await paidOrder(customer, coupon);
    await registerInvoice(admin, {
      orderId: paid.id,
      version: paid.version,
      ...nfe(paid.number),
    });
    await drain();
    return current(paid.id);
  }

  it("cliente cancela o pedido aguardando pagamento: o Pix aberto é cancelado", async () => {
    const lara = user("lara");
    const order = await checkout(lara);
    await payWithPix(lara, order.id);
    await drain();
    const waiting = (await getCustomerOrder(lara, order.id))!;

    // Pedido de outro cliente é tratado como inexistente
    await expect(
      cancelOrderByCustomer(user("intrusa"), {
        orderId: order.id,
        version: waiting.version,
      }),
    ).rejects.toThrow("Pedido não encontrado");
    // Versão desatualizada é recusada
    await expect(
      cancelOrderByCustomer(lara, { orderId: order.id, version: 1 }),
    ).rejects.toThrow();

    const canceled = await cancelOrderByCustomer(lara, {
      orderId: order.id,
      version: waiting.version,
    });
    expect(canceled.status).toBe("CANCELADO");
    await drain();
    expect(await paymentStatuses(lara, order.id)).toEqual(["CANCELADO"]);
    expect(sentTo(lara.email)).toContain(
      `Pedido #${order.number}: pedido cancelado`,
    );
    const [event] = await db.query(
      `SELECT payload FROM outbox_events WHERE type = 'pedido.cancelado' AND aggregate_id = $1`,
      [order.id],
    );
    expect(event.payload).toMatchObject({
      previousStatus: "AGUARDANDO_PAGAMENTO",
      paid: false,
      actorId: lara.id,
      reason: "Cancelado pelo cliente.",
    });
    // Cancelado não cancela de novo
    await expect(
      cancelOrderByCustomer(lara, {
        orderId: order.id,
        version: canceled.version,
      }),
    ).rejects.toThrow("não pode mais ser cancelado");
  });

  it("equipe cancela o pedido faturado: reembolso, fila de impressão e cupom liberados", async () => {
    const otto = user("otto");
    const order = await invoiced(otto, "PIPOCA5");
    const [job] = await listOrderPrintJobs(operador, order.id);
    expect(job.stage).toBe("NA_FILA");

    await expect(
      cancelOrderByStaff(operador, {
        orderId: order.id,
        version: order.version,
        reason: "x",
      }),
    ).rejects.toThrow("motivo");
    await expect(
      cancelOrderByStaff(otto, {
        orderId: order.id,
        version: order.version,
        reason: "Cliente pediu",
      }),
    ).rejects.toThrow();

    await cancelOrderByStaff(operador, {
      orderId: order.id,
      version: order.version,
      reason: "Cliente pediu pelo atendimento",
    });
    await drain();

    expect((await current(order.id)).status).toBe("CANCELADO");
    expect(await paymentStatuses(otto, order.id)).toEqual(["REEMBOLSADO"]);
    const [canceledJob] = await listOrderPrintJobs(operador, order.id);
    expect(canceledJob.canceledAt).toEqual(expect.any(Date));
    const board = await getProductionBoard(operador, {
      material: null,
      size: null,
    });
    expect(
      board.flatMap((c) => c.jobs).some((j) => j.orderId === order.id),
    ).toBe(false);
    await expect(
      advancePrintJob(operador, {
        jobId: canceledJob.id,
        version: canceledJob.version,
        to: "IMPRIMINDO",
      }),
    ).rejects.toThrow("Pedido cancelado");
    const [history] = await db.query(
      `SELECT to_stage, reason FROM print_job_history WHERE print_job_id = $1 ORDER BY at DESC LIMIT 1`,
      [job.id],
    );
    expect(history).toEqual({
      to_stage: "CANCELADO",
      reason: "Cliente pediu pelo atendimento",
    });
    const [audit] = await db.query(
      `SELECT actor_id, after FROM audit_logs WHERE action = 'ordering.pedido_cancelado' AND entity_id = $1`,
      [order.id],
    );
    expect(audit).toMatchObject({
      actor_id: operador.id,
      after: { status: "CANCELADO", paid: true },
    });
    expect(sentTo(otto.email)).toContain(
      `Pedido #${order.number}: pedido cancelado`,
    );

    // O uso do cupom (1 por cliente) foi liberado: o cliente compra de novo com ele
    const again = await checkout(otto, "PIPOCA5");
    expect(again.couponCode).toBe("PIPOCA5");

    // O reembolso devolvido pelo gateway não mexe no pedido já cancelado
    const [refundEvent] = await db.query(
      `SELECT count(*)::int AS n FROM outbox_events WHERE type = 'pagamento.reembolsado' AND aggregate_id = $1 AND processed_at IS NOT NULL AND last_error IS NULL`,
      [order.paymentId],
    );
    expect(refundEvent.n).toBe(1);
  });

  it("depois de a impressão começar não cancela", async () => {
    const pia = user("pia");
    const order = await invoiced(pia);
    const [job] = await listOrderPrintJobs(operador, order.id);
    await advancePrintJob(operador, {
      jobId: job.id,
      version: job.version,
      to: "IMPRIMINDO",
    });
    // Antes de o worker levar o pedido a EM_PRODUCAO: a produção é conferida
    await expect(
      cancelOrderByStaff(admin, {
        orderId: order.id,
        version: order.version,
        reason: "Desistência",
      }),
    ).rejects.toThrow("a impressão já começou");
    await drain();
    const inProduction = await current(order.id);
    expect(inProduction.status).toBe("EM_PRODUCAO");
    await expect(
      cancelOrderByCustomer(pia, {
        orderId: order.id,
        version: inProduction.version,
      }),
    ).rejects.toThrow("a impressão já começou");
  });

  it("Pix pago enquanto o cliente cancelava é reembolsado sozinho", async () => {
    const rui = user("rui");
    const order = await checkout(rui);
    await payWithPix(rui, order.id);
    await drain();
    const waiting = (await getCustomerOrder(rui, order.id))!;
    await cancelOrderByCustomer(rui, {
      orderId: order.id,
      version: waiting.version,
    });
    // O pagamento chega antes de o worker cancelar o Pix
    await simulatePixPaid(rui, order.id);
    await drain();
    expect((await current(order.id)).status).toBe("CANCELADO");
    expect(await paymentStatuses(rui, order.id)).toEqual(["REEMBOLSADO"]);
    const [stuck] = await db.query(
      `SELECT count(*)::int AS n FROM outbox_events WHERE aggregate_id IN (SELECT id::text FROM payments WHERE order_id = $1) AND processed_at IS NULL`,
      [order.id],
    );
    expect(stuck.n).toBe(0);
  });

  it("reembolso feito fora (painel ou chargeback) leva o pedido a REEMBOLSADO", async () => {
    const sol = user("sol");
    const paid = await paidOrder(sol);
    await db.transaction((manager) =>
      outboxEventBus.publish(manager, [
        {
          type: "pagamento.reembolsado",
          version: 1,
          aggregateId: paid.paymentId!,
          payload: {
            paymentId: paid.paymentId,
            orderId: paid.id,
            amountCents: paid.totalCents,
            status: "ESTORNADO",
          },
        },
      ]),
    );
    await drain();
    const refunded = await current(paid.id);
    expect(refunded.status).toBe("REEMBOLSADO");
    expect(refunded.history.at(-1)).toMatchObject({
      to: "REEMBOLSADO",
      actorId: null,
      reason: "Contestação (chargeback) no cartão.",
    });
    expect(sentTo(sol.email)).toContain(
      `Pedido #${paid.number}: pedido reembolsado`,
    );
  });
});

describe("comissão do artista (N2)", () => {
  it("o item grava o artista e a comissão vigente na venda", async () => {
    const artistId = randomUUID();
    await db.query(`UPDATE products SET artist_id = $1 WHERE id = $2`, [
      artistId,
      productId,
    ]);
    try {
      // Sem perfil (não deveria acontecer): vale a comissão padrão
      let order = await checkout(user("bia"));
      expect(order.items[0]).toMatchObject({ artistId, commissionBps: 2000 });

      await db.query(
        `INSERT INTO artist_profiles (id, user_id, slug, display_name, commission_bps, document_kind, document_enc, pix_key_type, pix_key_enc, terms_version, terms_accepted_at)
         VALUES ($1, $2, 'bia-arte', 'Bia Arte', 1500, 'CPF', 'x', 'EMAIL', 'x', 'v1', now())`,
        [randomUUID(), artistId],
      );
      order = await checkout(user("caio"));
      expect(order.items[0]).toMatchObject({ artistId, commissionBps: 1500 });
      const [row] = await db.query(
        `SELECT artist_id, commission_bps FROM order_items WHERE order_id = $1`,
        [order.id],
      );
      expect(row).toEqual({ artist_id: artistId, commission_bps: 1500 });
    } finally {
      await db.query(`UPDATE products SET artist_id = NULL WHERE id = $1`, [
        productId,
      ]);
    }
  });

  it("produto da casa fica sem artista", async () => {
    const order = await checkout(user("davi"));
    expect(order.items[0]).toMatchObject({
      artistId: null,
      commissionBps: null,
    });
  });
});

describe("conta excluída (LGPD)", () => {
  it("o pedido fica sem o e-mail, o CPF e o telefone, e o carrinho é apagado", async () => {
    const customer = user("gil-exclui");
    const order = await checkout(customer);
    await addSavedAddress(customer, {
      label: "Casa",
      address,
      makeDefault: false,
    });
    await addToCart({ cartId: null, customerId: customer.id }, SKU, 2);
    expect(await hasOpenOrders(customer.id)).toBe(true);
    await db.query(`UPDATE orders SET status = 'EXPIRADO' WHERE id = $1`, [
      order.id,
    ]);
    expect(await hasOpenOrders(customer.id)).toBe(false);

    const email = `excluida-${customer.id}@anonimo.invalid`;
    await db.transaction((manager) =>
      outboxEventBus.publish(manager, [
        {
          type: "usuario.anonimizado",
          version: 1,
          aggregateId: customer.id,
          payload: { userId: customer.id, anonymizedEmail: email },
        },
      ]),
    );
    await drain();
    const [row] = await db.query(
      `SELECT customer_email, customer_name FROM orders WHERE id = $1`,
      [order.id],
    );
    expect(row).toEqual({ customer_email: email, customer_name: "Ana Clara" });
    // CPF e telefone saem do pedido junto com a conta
    const [contact] = await db.query(
      `SELECT buyer_document_enc, buyer_phone FROM orders WHERE id = $1`,
      [order.id],
    );
    expect(contact).toEqual({ buyer_document_enc: null, buyer_phone: null });
    expect(await getLastBuyerContact(customer)).toBeNull();
    const [{ count }] = await db.query(
      `SELECT count(*)::int AS count FROM carts WHERE customer_id = $1`,
      [customer.id],
    );
    expect(count).toBe(0);
    // Os endereços guardados na conta saem de vez
    expect(await listSavedAddresses(customer)).toEqual([]);
  });
});

describe("endereços guardados (L2)", () => {
  const at = (street: string): ShippingAddress => ({ ...address, street });

  it("guarda até 5; o primeiro vira o padrão; apagar o padrão promove o mais novo", async () => {
    const ana = user("ana-enderecos");
    const first = await addSavedAddress(ana, {
      label: "Casa",
      address: at("Rua 1"),
      makeDefault: false,
    });
    const second = await addSavedAddress(ana, {
      label: null,
      address: at("Rua 2"),
      makeDefault: false,
    });
    let list = await listSavedAddresses(ana);
    expect(list.map((a) => [a.address.street, a.isDefault])).toEqual([
      ["Rua 1", true],
      ["Rua 2", false],
    ]);

    // Novo como padrão: só um padrão por conta
    const third = await addSavedAddress(ana, {
      label: "Trabalho",
      address: at("Rua 3"),
      makeDefault: true,
    });
    list = await listSavedAddresses(ana);
    expect(list.filter((a) => a.isDefault).map((a) => a.id)).toEqual([third]);

    await makeSavedAddressDefault(ana, second);
    await updateSavedAddress(ana, first, {
      label: "Casa nova",
      address: { ...at("Rua 1"), complement: "ap 2" },
      makeDefault: false,
    });
    list = await listSavedAddresses(ana);
    expect(list[0].id).toBe(second);
    expect(list.find((a) => a.id === first)).toMatchObject({
      label: "Casa nova",
      address: { complement: "ap 2" },
      isDefault: false,
    });

    await removeSavedAddress(ana, second);
    list = await listSavedAddresses(ana);
    expect(list.map((a) => [a.id, a.isDefault])).toEqual([
      [third, true],
      [first, false],
    ]);

    // Limite: 5 por conta, mesmo com envios ao mesmo tempo
    const results = await Promise.allSettled(
      [4, 5, 6, 7].map((n) =>
        addSavedAddress(ana, {
          label: null,
          address: at(`Rua ${n}`),
          makeDefault: false,
        }),
      ),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(3);
    expect(results.find((r) => r.status === "rejected")).toMatchObject({
      reason: { name: "OrderError" },
    });
    expect(await listSavedAddresses(ana)).toHaveLength(MAX_SAVED_ADDRESSES);
  });

  it("o endereço de outra pessoa é tratado como inexistente (IDOR)", async () => {
    const dono = user("dono-endereco");
    const outro = user("outro-endereco");
    const id = await addSavedAddress(dono, {
      label: null,
      address,
      makeDefault: false,
    });
    expect(await listSavedAddresses(outro)).toEqual([]);
    const change = { label: "Meu", address, makeDefault: true };
    await expect(updateSavedAddress(outro, id, change)).rejects.toThrow(
      "Endereço não encontrado.",
    );
    await expect(makeSavedAddressDefault(outro, id)).rejects.toThrow(
      "Endereço não encontrado.",
    );
    await expect(removeSavedAddress(outro, id)).rejects.toThrow(
      "Endereço não encontrado.",
    );
    expect(await listSavedAddresses(dono)).toMatchObject([
      { id, label: null, isDefault: true },
    ]);
  });

  it("o pedido guarda o próprio endereço: mudar o salvo não mexe nele", async () => {
    const bia = user("bia-snapshot");
    const id = await addSavedAddress(bia, {
      label: null,
      address,
      makeDefault: true,
    });
    const order = await checkout(bia);
    await updateSavedAddress(bia, id, {
      label: null,
      address: at("Rua Outra"),
      makeDefault: true,
    });
    await removeSavedAddress(bia, id);
    expect((await getCustomerOrder(bia, order.id))!.address.street).toBe(
      address.street,
    );
  });
});

describe("troca da DATA_ENCRYPTION_KEY", () => {
  const original = {
    key: process.env.DATA_ENCRYPTION_KEY,
    previous: process.env.DATA_ENCRYPTION_KEY_PREVIOUS,
  };
  const useKeys = (key?: string, previous?: string) => {
    process.env.DATA_ENCRYPTION_KEY = key;
    if (previous) process.env.DATA_ENCRYPTION_KEY_PREVIOUS = previous;
    else delete process.env.DATA_ENCRYPTION_KEY_PREVIOUS;
  };
  afterAll(() => useKeys(original.key, original.previous));

  it("recifra o CPF do comprador; o pedido segue legível só com a chave nova", async () => {
    const oldKey = randomBytes(32).toString("base64");
    const newKey = randomBytes(32).toString("base64");
    useKeys(oldKey);
    const customer = user(randomUUID());
    const order = await checkout(customer);
    const stored = async () =>
      (
        await db.query(`SELECT buyer_document_enc FROM orders WHERE id = $1`, [
          order.id,
        ])
      )[0].buyer_document_enc as string;
    const before = await stored();

    useKeys(newKey, oldKey);
    const [report] = await reencryptBuyerDocuments({ dryRun: false });
    expect(report).toMatchObject({
      table: "orders",
      column: "buyer_document_enc",
    });
    // Pedidos de outros testes estão em outra chave e aparecem como falha
    expect(report.failed).not.toContain(order.id);
    expect(await stored()).not.toBe(before);

    useKeys(newKey);
    expect(await getLastBuyerContact(customer)).toEqual({
      document: "52998224725",
      phone: "11912345678",
    });
  });
});
