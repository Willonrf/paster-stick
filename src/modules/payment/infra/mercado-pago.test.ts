import { describe, expect, it, vi } from "vitest";
import cardApproved from "./fixtures/order-card-approved.json";
import cardRejected from "./fixtures/order-card-rejected-402.json";
import pixPending from "./fixtures/order-pix-pending.json";
import pixRejected from "./fixtures/order-pix-rejected-402.json";
import pixCanceled from "./fixtures/order-pix-canceled.json";
import cardRefunded from "./fixtures/order-card-refunded.json";
import refundSummary from "./fixtures/order-refund-201.json";
import { chargeDetails as details } from "./fixtures/charge-details";
import {
  createMercadoPagoGateway,
  expirationTime,
  mapStatus,
  orderItems,
  toCents,
  toGatewayPayment,
  toReais,
} from "./mercado-pago";

// Contrato com a API de Orders: respostas gravadas no sandbox do Mercado Pago
// (fixtures/order-*.json, 07/12/2026), conferidas campo a campo pelo adapter.

const ORDER = "74abf7bd-4f87-4599-8180-c4e34d0aeff1";
const NOW = new Date("2026-12-07T20:00:00Z");

function fakeFetch(status: number, body: unknown) {
  return vi.fn<typeof fetch>(
    async () =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  );
}

const card = {
  token: "9f3003b0b5e878603a9cef6eeba136a0",
  paymentMethodId: "visa",
  issuerId: "25",
  installments: 2,
  payerEmail: "ana@exemplo.com",
  identification: { type: "CPF", number: "19119119100" },
};

describe("toGatewayPayment", () => {
  it("lê um Pix aguardando transferência com o copia e cola", () => {
    expect(toGatewayPayment(pixPending)).toMatchObject({
      providerPaymentId: "ORDTST01M99254VTQDYEY4AKY3BZFPQP",
      orderId: "diag-sandbox",
      method: "PIX",
      status: "PENDENTE",
      statusDetail: "waiting_transfer",
      amountCents: 100,
      installments: null,
      pixCode: expect.stringMatching(/^000201/),
      expiresAt: new Date("2026-12-08T20:12:07.757Z"),
    });
  });

  it("lê cartão aprovado e o recusado que vem dentro do 402", () => {
    expect(toGatewayPayment(cardApproved)).toMatchObject({
      providerPaymentId: "ORDTST01M9926P5965V14M9ZRQDMZCDP",
      method: "CARTAO",
      status: "APROVADO",
      statusDetail: "accredited",
      amountCents: 500,
      installments: 1,
      pixCode: null,
      expiresAt: null,
    });
    expect(toGatewayPayment(cardRejected.data)).toMatchObject({
      orderId: ORDER,
      status: "RECUSADO",
      statusDetail: "rejected_by_issuer",
      amountCents: 1994,
    });
  });

  it("mapeia os status da order", () => {
    expect(
      [
        "created",
        "processing",
        "action_required",
        "processed",
        "failed",
        "canceled",
        "expired",
        "refunded",
        "charged_back",
      ].map(mapStatus),
    ).toEqual([
      "PENDENTE",
      "PENDENTE",
      "PENDENTE",
      "APROVADO",
      "RECUSADO",
      "CANCELADO",
      "CANCELADO",
      "REEMBOLSADO",
      "ESTORNADO",
    ]);
  });

  it("recusa resposta fora do contrato", () => {
    expect(() =>
      toGatewayPayment({ id: "ORD1", status: "processed" }),
    ).toThrow();
  });
});

describe("valores e prazos", () => {
  it("converte reais em texto para centavos sem float, e de volta", () => {
    expect(toCents("19.94")).toBe(1994);
    expect(toCents("5")).toBe(500);
    expect(toCents("0.1")).toBe(10);
    expect(() => toCents("1,00")).toThrow("Valor inválido");
    expect(toReais(1994)).toBe("19.94");
    expect(toReais(500)).toBe("5.00");
    expect(toReais(7)).toBe("0.07");
  });

  it("expira o Pix em minutos até o prazo do pedido (mínimo 1)", () => {
    expect(expirationTime(new Date("2026-12-07T20:30:00Z"), NOW)).toBe("PT30M");
    expect(expirationTime(new Date("2026-12-07T20:00:20Z"), NOW)).toBe("PT1M");
  });
});

describe("orderItems", () => {
  it("fecha o total com frete e desconto (item negativo)", () => {
    const withDiscount = { ...details, discountCents: 250 };
    expect(orderItems(withDiscount, 1744)?.slice(-2)).toEqual([
      {
        title: "Frete SEDEX",
        external_code: "FRETE",
        quantity: 1,
        unit_price: "9.94",
      },
      {
        title: "Desconto",
        external_code: "DESCONTO",
        quantity: 1,
        unit_price: "-2.50",
      },
    ]);
  });

  it("sem frete nem desconto, só os itens; soma diferente do total omite os itens", () => {
    const free = { ...details, shipping: { label: "Frete grátis", cents: 0 } };
    expect(orderItems(free, 1000)).toHaveLength(1);
    expect(orderItems(details, 1)).toBeUndefined();
  });

  it("corta o SKU no limite de 30 caracteres do external_code", () => {
    const longSku = {
      ...details,
      items: [
        {
          ...details.items[0],
          code: "PS-PASTEL-VOADOR-17966713462949CC4-8x8-VB",
        },
      ],
    };
    expect(orderItems(longSku, 1994)?.[0].external_code).toBe(
      "PS-PASTEL-VOADOR-1796671346294",
    );
  });

  it("sem sobrenome não envia last_name; complemento só quando existe", async () => {
    const fetch = fakeFetch(201, pixPending);
    const gateway = createMercadoPagoGateway({ accessToken: "t", fetch });
    await gateway.createPix({
      idempotencyKey: "k",
      orderId: ORDER,
      description: "",
      amountCents: 1994,
      payerEmail: "ana@exemplo.com",
      expiresAt: new Date(Date.now() + 60_000),
      details: {
        ...details,
        deviceId: null,
        payer: {
          firstName: "Ana",
          lastName: "",
          registeredAt: null,
          document: null,
          phone: null,
        },
        address: { ...details.address, complement: "Apto 12" },
      },
    });
    const [, init] = fetch.mock.calls[0];
    const body = JSON.parse(String(init?.body));
    expect(body.payer).not.toHaveProperty("last_name");
    expect(body.payer).not.toHaveProperty("identification");
    expect(body.payer).not.toHaveProperty("phone");
    expect(body).not.toHaveProperty("additional_info");
    expect(body.shipment.address.complement).toBe("Apto 12");
    expect(init?.headers).not.toHaveProperty("X-meli-session-id");
  });
});

describe("createMercadoPagoGateway", () => {
  it("cria o Pix como order com idempotência, valor em texto e prazo", async () => {
    const fetch = fakeFetch(201, pixPending);
    const gateway = createMercadoPagoGateway({
      accessToken: "APP_USR-token",
      fetch,
      now: () => NOW,
    });
    const payment = await gateway.createPix({
      idempotencyKey: `pix-${ORDER}-1`,
      orderId: ORDER,
      description: "Pedido #1018 Paster Stick",
      amountCents: 1994,
      payerEmail: "ana@exemplo.com",
      expiresAt: new Date("2026-12-07T20:30:00Z"),
      details,
    });
    expect(payment.status).toBe("PENDENTE");
    const [url, init] = fetch.mock.calls[0];
    expect(url).toBe("https://api.mercadopago.com/v1/orders");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      Authorization: "Bearer APP_USR-token",
      "X-Idempotency-Key": `pix-${ORDER}-1`,
      "X-meli-session-id": "armor.device-de-teste",
    });
    const address = {
      zip_code: "01310100",
      street_name: "Avenida Paulista",
      street_number: "1000",
      neighborhood: "Bela Vista",
      city: "São Paulo",
      state: "SP",
    };
    expect(JSON.parse(String(init?.body))).toEqual({
      type: "online",
      processing_mode: "automatic",
      external_reference: ORDER,
      description: "Pedido #1018 Paster Stick",
      total_amount: "19.94",
      expiration_time: "PT30M",
      payer: {
        email: "ana@exemplo.com",
        first_name: "Ana",
        last_name: "Clara Souza",
        // CPF e celular do checkout (qualidade da integração e antifraude)
        identification: { type: "CPF", number: "52998224725" },
        phone: { area_code: "11", number: "912345678" },
        address,
      },
      shipment: { address },
      additional_info: {
        "payer.registration_date": "2026-11-20T13:00:00.000Z",
      },
      items: [
        {
          title: "Pastel Voador",
          description: "Adesivo 8 × 8 cm · Vinil brilho",
          external_code: "PS-PASTEL-8x8-VB",
          category_id: "others",
          type: "physical",
          quantity: 1,
          unit_price: "10.00",
        },
        {
          title: "Frete SEDEX",
          external_code: "FRETE",
          quantity: 1,
          unit_price: "9.94",
        },
      ],
      transactions: {
        payments: [
          {
            amount: "19.94",
            payment_method: { id: "pix", type: "bank_transfer" },
          },
        ],
      },
    });
  });

  it("paga crédito ou débito com o token do cartão, sem dado de cartão", async () => {
    const fetch = fakeFetch(201, cardApproved);
    const gateway = createMercadoPagoGateway({ accessToken: "t", fetch });
    const input = {
      idempotencyKey: "chave",
      orderId: ORDER,
      description: "Pedido #1018 Paster Stick",
      amountCents: 1994,
      details,
    };
    await gateway.createCard({ ...input, card });
    await gateway.createCard({
      ...input,
      card: { ...card, paymentMethodId: "debelo", installments: 1 },
    });
    const body = (n: number) =>
      JSON.parse(String(fetch.mock.calls[n][1]?.body));
    expect(body(0)).toMatchObject({
      payer: {
        email: "ana@exemplo.com",
        first_name: "Ana",
        // o CPF do titular do cartão (Brick) vale sobre o do checkout
        identification: { type: "CPF", number: "19119119100" },
        phone: { area_code: "11", number: "912345678" },
      },
      items: expect.any(Array),
      transactions: {
        payments: [
          {
            amount: "19.94",
            payment_method: {
              id: "visa",
              type: "credit_card",
              token: card.token,
              installments: 2,
              statement_descriptor: "PASTERSTICK",
            },
          },
        ],
      },
    });
    expect(body(1).transactions.payments[0].payment_method).toMatchObject({
      id: "debelo",
      type: "debit_card",
      installments: 1,
    });
  });

  it("cartão recusado (402) vira pagamento RECUSADO, não erro", async () => {
    const gateway = createMercadoPagoGateway({
      accessToken: "t",
      fetch: fakeFetch(402, cardRejected),
    });
    const payment = await gateway.createCard({
      idempotencyKey: "chave",
      orderId: ORDER,
      description: "Pedido #1018 Paster Stick",
      amountCents: 1994,
      card,
      details,
    });
    expect(payment).toMatchObject({
      status: "RECUSADO",
      statusDetail: "rejected_by_issuer",
    });
  });

  it("Pix recusado pelo antifraude (402) vira RECUSADO com o motivo", async () => {
    const gateway = createMercadoPagoGateway({
      accessToken: "t",
      fetch: fakeFetch(402, pixRejected),
    });
    const payment = await gateway.createPix({
      idempotencyKey: "k",
      orderId: ORDER,
      description: "",
      amountCents: 1994,
      payerEmail: "ana@exemplo.com",
      expiresAt: new Date(Date.now() + 60_000),
      details,
    });
    expect(payment).toMatchObject({
      method: "PIX",
      status: "RECUSADO",
      statusDetail: "high_risk",
      pixCode: null,
    });
  });

  it("cancela a order com idempotência; já cancelada (409) vale a consulta", async () => {
    const id = "ORDTST01M997A0TSF5J33G77J2B3VMF4";
    const local = {
      providerPaymentId: id,
      orderId: ORDER,
      method: "PIX" as const,
      amountCents: 1994,
    };
    const ok = fakeFetch(200, pixCanceled);
    const gateway = createMercadoPagoGateway({ accessToken: "t", fetch: ok });
    expect(await gateway.cancel(local)).toMatchObject({
      providerPaymentId: id,
      status: "CANCELADO",
      statusDetail: "canceled_transaction",
    });
    const [url, init] = ok.mock.calls[0];
    expect(url).toBe(`https://api.mercadopago.com/v1/orders/${id}/cancel`);
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({
      "X-Idempotency-Key": `cancel-${id}`,
    });

    const conflict = vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith("/cancel")
        ? new Response(
            JSON.stringify({ errors: [{ code: "order_already_canceled" }] }),
            { status: 409 },
          )
        : new Response(JSON.stringify(pixCanceled), { status: 200 }),
    );
    const again = createMercadoPagoGateway({
      accessToken: "t",
      fetch: conflict,
    });
    expect((await again.cancel(local)).status).toBe("CANCELADO");
    expect(conflict.mock.calls[1][0]).toBe(
      `https://api.mercadopago.com/v1/orders/${id}`,
    );
    expect(() => again.cancel({ ...local, providerPaymentId: "../x" })).toThrow(
      "inválido",
    );
  });

  it("consulta a order e propaga erros da API", async () => {
    const ok = fakeFetch(200, cardApproved);
    const gateway = createMercadoPagoGateway({
      accessToken: "t",
      baseUrl: "https://mp.exemplo/",
      fetch: ok,
    });
    await gateway.getPayment("ORDTST01M9926P5965V14M9ZRQDMZCDP");
    expect(ok.mock.calls[0][0]).toBe(
      "https://mp.exemplo/v1/orders/ORDTST01M9926P5965V14M9ZRQDMZCDP",
    );
    expect(() => gateway.getPayment("../users")).toThrow("inválido");
    expect(() => gateway.getPayment("1325413867")).toThrow("inválido");
    const failing = (status: number, body: unknown) =>
      createMercadoPagoGateway({
        accessToken: "t",
        fetch: fakeFetch(status, body),
      });
    await expect(
      failing(404, { message: "resource not found" }).getPayment("ORD1"),
    ).rejects.toThrow("Mercado Pago respondeu 404");
    await expect(
      failing(402, { errors: [{ code: "failed" }] }).getPayment("ORD1"),
    ).rejects.toThrow("Mercado Pago respondeu 402");
  });
});

describe("reembolso (gravado no sandbox em 08/12/2026)", () => {
  const id = "ORDTST01M9B6RW8EMBPJVVK2ZF7GPF53";
  const local = {
    providerPaymentId: id,
    orderId: cardRefunded.external_reference,
    method: "CARTAO" as const,
    amountCents: 1994,
  };
  const route = (refund: Response) =>
    vi.fn<typeof fetch>(async (input) =>
      String(input).endsWith("/refund")
        ? refund
        : new Response(JSON.stringify(cardRefunded), { status: 200 }),
    );

  it("reembolsa com idempotência e consulta a order (a resposta é só um resumo)", async () => {
    const fetch = route(
      new Response(JSON.stringify(refundSummary), { status: 201 }),
    );
    const gateway = createMercadoPagoGateway({ accessToken: "t", fetch });
    expect(await gateway.refund(local)).toMatchObject({
      providerPaymentId: id,
      method: "CARTAO",
      status: "REEMBOLSADO",
      statusDetail: "refunded",
      amountCents: 1994,
    });
    const [[refundUrl, init], [getUrl]] = fetch.mock.calls;
    expect(refundUrl).toBe(
      `https://api.mercadopago.com/v1/orders/${id}/refund`,
    );
    expect(init?.method).toBe("POST");
    expect(init?.body).toBeUndefined();
    expect(init?.headers).toMatchObject({
      "X-Idempotency-Key": `refund-${id}`,
    });
    expect(getUrl).toBe(`https://api.mercadopago.com/v1/orders/${id}`);
  });

  it("já reembolsada (409 order_already_refunded) vale a consulta", async () => {
    const fetch = route(
      new Response(
        JSON.stringify({
          errors: [
            {
              code: "order_already_refunded",
              message: "the order is already refunded.",
            },
          ],
        }),
        { status: 409 },
      ),
    );
    const gateway = createMercadoPagoGateway({ accessToken: "t", fetch });
    expect((await gateway.refund(local)).status).toBe("REEMBOLSADO");
  });

  it("outras falhas sobem (o handler tenta de novo e depois vai para a dead letter)", async () => {
    const fetch = route(new Response("{}", { status: 500 }));
    const gateway = createMercadoPagoGateway({ accessToken: "t", fetch });
    await expect(gateway.refund(local)).rejects.toThrow(
      "Mercado Pago respondeu 500",
    );
    expect(() =>
      gateway.refund({ ...local, providerPaymentId: "../x" }),
    ).toThrow("inválido");
  });
});
