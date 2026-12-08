import { describe, expect, it, vi } from "vitest";
import type { EntityManager } from "typeorm";
import type { CurrentUser } from "@/modules/identity";
import type { Payment } from "../domain/payment";
import { makePaymentHandlers } from "./handlers";
import { makePayments } from "./payments";
import type {
  CardData,
  GatewayPayment,
  OrderForPayment,
  PaymentGateway,
  PaymentRepository,
} from "./ports";

const ORDER_ID = "8b0f7c1e-2d3a-4f5b-9c6d-7e8f9a0b1c2d";
const NOW = new Date("2026-12-07T20:00:00Z");

const user: CurrentUser = {
  id: "cliente-1",
  email: "ana@exemplo.com",
  name: "Ana Souza",
  roles: ["CLIENTE"],
  twoFactorEnabled: false,
};

const order: OrderForPayment = {
  id: ORDER_ID,
  number: 1001,
  customerId: user.id,
  customerEmail: user.email,
  customerName: user.name,
  customerRegisteredAt: null,
  items: [],
  subtotalCents: 1000,
  discountCents: 0,
  shippingCents: 994,
  totalCents: 1994,
  shippingService: "SEDEX",
  address: {
    postalCode: "01310100",
    street: "Avenida Paulista",
    number: "1000",
    complement: null,
    district: "Bela Vista",
    city: "São Paulo",
    state: "SP",
  },
  status: "AGUARDANDO_PAGAMENTO",
  expiresAt: new Date(NOW.getTime() + 30 * 60_000),
};

const card: CardData = {
  token: "token-do-brick",
  paymentMethodId: "visa",
  paymentTypeId: "credit_card",
  issuerId: null,
  installments: 1,
  payerEmail: user.email,
  identification: null,
};

const gatewayPayment = (over: Partial<GatewayPayment>): GatewayPayment => ({
  providerPaymentId: "ORDTST1",
  orderId: ORDER_ID,
  method: "CARTAO",
  status: "APROVADO",
  statusDetail: "accredited",
  amountCents: 1994,
  installments: 1,
  pixCode: null,
  expiresAt: null,
  raw: {},
  ...over,
});

const stored = (over: Partial<Payment>): Payment => ({
  id: "pagamento-1",
  orderId: ORDER_ID,
  customerId: user.id,
  provider: "mercado_pago",
  providerPaymentId: "ORDTST1",
  method: "PIX",
  status: "PENDENTE",
  statusDetail: "waiting_transfer",
  amountCents: 1994,
  installments: null,
  pixCode: "000201",
  expiresAt: null,
  createdAt: NOW,
  ...over,
});

function setup(options: {
  gp?: GatewayPayment;
  foundOrder?: OrderForPayment | null;
  payments?: Payment[];
  cardsOnOrder?: number;
  cardsLastHour?: number;
}) {
  const gateway = {
    provider: "mercado_pago",
    createPix: vi.fn(),
    createCard: vi.fn(async () => options.gp ?? gatewayPayment({})),
    getPayment: vi.fn(async () => options.gp ?? gatewayPayment({})),
    cancel: vi.fn(async (p: Pick<Payment, "providerPaymentId">) =>
      gatewayPayment({
        providerPaymentId: p.providerPaymentId,
        method: "PIX",
        status: "CANCELADO",
        statusDetail: "canceled_transaction",
      }),
    ),
    refund: vi.fn(async (p: Pick<Payment, "providerPaymentId" | "method">) =>
      gatewayPayment({
        providerPaymentId: p.providerPaymentId,
        method: p.method,
        status: "REEMBOLSADO",
        statusDetail: "refunded",
      }),
    ),
  } satisfies PaymentGateway;
  const repository = {
    lockOrInsert: vi.fn(async (_m: EntityManager, p: Omit<Payment, "id">) => ({
      payment: stored({ ...p, status: "PENDENTE" }),
      inserted: false,
    })),
    updateStatus: vi.fn(),
    listByOrder: vi.fn(async () => options.payments ?? []),
    countByOrder: vi.fn(async () => options.cardsOnOrder ?? 0),
    countRecentByCustomer: vi.fn(async () => options.cardsLastHour ?? 0),
  } as unknown as PaymentRepository;
  const find = vi.fn(async () =>
    options.foundOrder === undefined ? order : options.foundOrder,
  );
  const publish = vi.fn();
  const payments = makePayments({
    gateway,
    orders: { find },
    repository,
    events: { publish },
    read: async () => ({}) as EntityManager,
    write: async (run) => run({} as EntityManager),
    now: () => NOW,
  });
  return { payments, gateway, repository, find, publish };
}

describe("sync (webhook)", () => {
  it("ignora cobrança cujo external_reference não é pedido da loja", async () => {
    // Order de outra integração na mesma conta do Mercado Pago
    const { payments, find, repository } = setup({
      gp: gatewayPayment({ orderId: "diag-sandbox", method: "PIX" }),
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    expect(await payments.sync("ORDTST01M99254VTQDYEY4AKY3BZFPQP")).toBeNull();
    // Nem consulta o banco: "diag-sandbox" não tem formato de id de pedido
    expect(find).not.toHaveBeenCalled();
    expect(repository.lockOrInsert).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("ignorado"));
    warn.mockRestore();
  });
});

describe("payWithCard: limite de tentativas", () => {
  it("cobra dentro do limite", async () => {
    const { payments, gateway } = setup({ cardsOnOrder: 4, cardsLastHour: 9 });
    await payments.payWithCard(user, ORDER_ID, card);
    expect(gateway.createCard).toHaveBeenCalledOnce();
  });

  it("recusa a 6ª tentativa no mesmo pedido sem chamar o gateway", async () => {
    const { payments, gateway } = setup({ cardsOnOrder: 5 });
    await expect(payments.payWithCard(user, ORDER_ID, card)).rejects.toThrow(
      "Limite de tentativas com cartão neste pedido",
    );
    expect(gateway.createCard).not.toHaveBeenCalled();
  });

  it("recusa a 11ª tentativa do cliente na última hora", async () => {
    const { payments, gateway, repository } = setup({ cardsLastHour: 10 });
    await expect(payments.payWithCard(user, ORDER_ID, card)).rejects.toThrow(
      "Muitas tentativas com cartão",
    );
    expect(gateway.createCard).not.toHaveBeenCalled();
    expect(repository.countRecentByCustomer).toHaveBeenCalledWith(
      expect.anything(),
      user.id,
      "CARTAO",
      new Date("2026-12-07T19:00:00Z"),
    );
  });
});

describe("cancelOtherPending", () => {
  it("cancela no gateway o Pix pendente do pedido pago com cartão", async () => {
    const pix = stored({ id: "pix", providerPaymentId: "ORDTSTPIX" });
    const approved = stored({
      id: "cartao",
      method: "CARTAO",
      status: "APROVADO",
      providerPaymentId: "ORDTSTCARTAO",
    });
    const recused = stored({ id: "velho", status: "RECUSADO" });
    const { payments, gateway, repository } = setup({
      payments: [approved, pix, recused],
    });

    expect(await payments.cancelOtherPending(ORDER_ID, "cartao")).toBe(1);
    expect(gateway.cancel).toHaveBeenCalledExactlyOnceWith(pix);
    expect(repository.updateStatus).toHaveBeenCalledWith(
      expect.anything(),
      "pagamento-1",
      expect.objectContaining({ status: "CANCELADO" }),
    );
  });

  it("sem pendentes não chama o gateway", async () => {
    const { payments, gateway } = setup({ payments: [] });
    expect(await payments.cancelOtherPending(ORDER_ID, "cartao")).toBe(0);
    expect(gateway.cancel).not.toHaveBeenCalled();
  });

  it("pago depois de o cliente cancelar: reembolsa o aprovado", async () => {
    const pix = stored({
      id: "pix",
      status: "APROVADO",
      providerPaymentId: "ORDTSTPIX",
    });
    const { payments, gateway } = setup({
      payments: [pix],
      foundOrder: { ...order, status: "CANCELADO" },
    });
    expect(await payments.cancelOtherPending(ORDER_ID, "pix")).toBe(0);
    expect(gateway.refund).toHaveBeenCalledExactlyOnceWith(pix);
  });

  it("pedido que sumiu não cancela nada", async () => {
    const { payments, gateway } = setup({
      payments: [stored({})],
      foundOrder: null,
    });
    expect(await payments.cancelOtherPending(ORDER_ID, "cartao")).toBe(0);
    expect(gateway.cancel).not.toHaveBeenCalled();
  });
});

describe("handler payment.cancelar_pendentes", () => {
  it("chama o cancelamento com o pedido e o pagamento aprovados", async () => {
    const cancelOtherPending = vi.fn(async () => 1);
    const [handler] = makePaymentHandlers({
      cancelOtherPending,
      compensateCanceledOrder: vi.fn(),
    });
    const event = {
      id: "evento",
      type: "pagamento.aprovado",
      version: 1,
      occurredAt: NOW,
      aggregateId: "cartao",
      payload: { orderId: ORDER_ID, paymentId: "cartao" },
    } as unknown as Parameters<typeof handler.handle>[0];
    await handler.handle(event, {} as EntityManager);
    expect(cancelOtherPending).toHaveBeenCalledWith(ORDER_ID, "cartao");
    await expect(
      handler.handle({ ...event, version: 2 }, {} as EntityManager),
    ).rejects.toThrow("v2 não suportado");
  });
});

describe("compensateCanceledOrder (saga do cancelamento)", () => {
  it("reembolsa o aprovado e cancela o pendente; ignora o resto", async () => {
    const approved = stored({
      id: "cartao",
      method: "CARTAO",
      status: "APROVADO",
      providerPaymentId: "ORDTSTCARTAO",
    });
    const pix = stored({ id: "pix", providerPaymentId: "ORDTSTPIX" });
    const done = [
      stored({ id: "recusado", status: "RECUSADO" }),
      stored({ id: "devolvido", status: "REEMBOLSADO" }),
    ];
    const { payments, gateway, repository } = setup({
      payments: [approved, pix, ...done],
    });

    expect(await payments.compensateCanceledOrder(ORDER_ID)).toEqual({
      refunded: 1,
      canceled: 1,
    });
    expect(gateway.refund).toHaveBeenCalledExactlyOnceWith(approved);
    expect(gateway.cancel).toHaveBeenCalledExactlyOnceWith(pix);
    expect(repository.updateStatus).toHaveBeenCalledWith(
      expect.anything(),
      "pagamento-1",
      expect.objectContaining({ status: "REEMBOLSADO" }),
    );
  });

  it("nada em aberto: não chama o gateway", async () => {
    const { payments, gateway } = setup({
      payments: [stored({ status: "CANCELADO" })],
    });
    expect(await payments.compensateCanceledOrder(ORDER_ID)).toEqual({
      refunded: 0,
      canceled: 0,
    });
    expect(gateway.refund).not.toHaveBeenCalled();
    expect(gateway.cancel).not.toHaveBeenCalled();
  });

  it("pedido que sumiu é erro (vai para a dead letter)", async () => {
    const { payments } = setup({
      payments: [stored({ status: "APROVADO" })],
      foundOrder: null,
    });
    await expect(payments.compensateCanceledOrder(ORDER_ID)).rejects.toThrow(
      "não existe",
    );
  });
});

describe("handler payment.compensar_cancelamento", () => {
  it("compensa o pedido cancelado", async () => {
    const compensateCanceledOrder = vi.fn(async () => ({}));
    const handler = makePaymentHandlers({
      cancelOtherPending: vi.fn(),
      compensateCanceledOrder,
    }).find((h) => h.eventType === "pedido.cancelado")!;
    const event = {
      id: "evento",
      type: "pedido.cancelado",
      version: 1,
      occurredAt: NOW,
      aggregateId: ORDER_ID,
      payload: { orderId: ORDER_ID },
    } as unknown as Parameters<typeof handler.handle>[0];
    await handler.handle(event, {} as EntityManager);
    expect(compensateCanceledOrder).toHaveBeenCalledWith(ORDER_ID);
    await expect(
      handler.handle({ ...event, version: 2 }, {} as EntityManager),
    ).rejects.toThrow("v2 não suportado");
  });
});

describe("listForStaff", () => {
  it("só a equipe lista; id inválido devolve vazio", async () => {
    const { payments } = setup({ payments: [stored({})] });
    const staff = {
      ...user,
      roles: ["OPERADOR_PRODUCAO" as const],
      twoFactorEnabled: true,
    };
    expect(await payments.listForStaff(staff, ORDER_ID)).toHaveLength(1);
    expect(await payments.listForStaff(staff, "x")).toEqual([]);
    await expect(payments.listForStaff(user, ORDER_ID)).rejects.toThrow();
  });
});
