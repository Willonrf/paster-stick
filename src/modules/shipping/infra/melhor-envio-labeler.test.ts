import { describe, expect, it } from "vitest";
import type { LabelRequest } from "../application/ports";
import { createMelhorEnvioLabeler, priceToCents } from "./melhor-envio-labeler";

const ID = "10b87ac0-e99d-4aa4-b8b0-b147a84e16bf";

const request: LabelRequest = {
  service: "PAC",
  from: {
    name: "Paster Stick",
    document: "11222333000181",
    kind: "empresa",
    stateRegister: null,
    phone: "11912345678",
    email: "loja@exemplo.com",
    postalCode: "01001000",
    street: "Praça da Sé",
    number: "1",
    complement: null,
    district: "Sé",
    city: "São Paulo",
    state: "SP",
  },
  to: {
    name: "Ana Souza",
    document: "52998224725",
    kind: "pessoa",
    stateRegister: null,
    phone: null,
    email: "ana@exemplo.com",
    postalCode: "20040002",
    street: "Rua A",
    number: "10",
    complement: "Ap 2",
    district: "Centro",
    city: "Rio de Janeiro",
    state: "RJ",
  },
  products: [{ name: "Gato", quantity: 3, unitCents: 1290 }],
  parcel: { widthCm: 16, lengthCm: 20, heightCm: 2, weightKg: 0.049 },
  insuranceCents: 3870,
  invoiceKey: "3".repeat(44),
  reminder: "Pedido #1001",
};

/** fetch falso: grava as chamadas e responde pela rota. */
function fakeFetch(routes: Record<string, { status?: number; body: unknown }>) {
  const calls: { url: string; init: RequestInit; body: unknown }[] = [];
  const fn = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      init,
      body: init.body === undefined ? undefined : JSON.parse(String(init.body)),
    });
    const path = url.replace(/^.*\/api\/v2\/me/, "");
    const route = routes[path];
    if (!route) throw new Error(`rota inesperada ${path}`);
    return new Response(JSON.stringify(route.body), {
      status: route.status ?? 200,
    });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

const labeler = (routes: Parameters<typeof fakeFetch>[0]) => {
  const fake = fakeFetch(routes);
  return {
    calls: fake.calls,
    me: createMelhorEnvioLabeler({
      token: "tok",
      userAgent: "Paster (a@b.c)",
      fetch: fake.fn,
    }),
  };
};

describe("priceToCents", () => {
  it("converte reais em centavos sem erro de float", () => {
    expect(priceToCents(25.35)).toBe(2535);
    expect(priceToCents(0.1 + 0.2)).toBe(30);
    expect(priceToCents("19.9")).toBe(1990);
    expect(priceToCents(7)).toBe(700);
    expect(() => priceToCents("-1")).toThrow();
  });
});

describe("createMelhorEnvioLabeler", () => {
  it("põe o frete no carrinho com remetente CNPJ, destinatário CPF e nota", async () => {
    const { me, calls } = labeler({
      "/cart": {
        status: 201,
        body: { id: ID, price: 25.35, status: "pending" },
      },
    });
    expect(await me.addToCart(request)).toEqual({
      providerShipmentId: ID,
      priceCents: 2535,
    });
    const [call] = calls;
    expect(call.url).toBe("https://sandbox.melhorenvio.com.br/api/v2/me/cart");
    expect(call.init.headers).toMatchObject({
      Authorization: "Bearer tok",
      "User-Agent": "Paster (a@b.c)",
    });
    expect(call.body).toMatchObject({
      service: 1,
      from: {
        document: "",
        company_document: "11222333000181",
        state_register: "ISENTO",
      },
      to: {
        document: "52998224725",
        complement: "Ap 2",
        postal_code: "20040002",
        state_abbr: "RJ",
      },
      products: [{ name: "Gato", quantity: 3, unitary_value: 12.9 }],
      volumes: [{ height: 2, width: 16, length: 20, weight: 0.049 }],
      options: {
        insurance_value: 38.7,
        non_commercial: false,
        invoice: { key: "3".repeat(44) },
        reminder: "Pedido #1001",
      },
    });
    expect((call.body as { to: object }).to).not.toHaveProperty(
      "company_document",
    );
  });

  it("recusa serviço sem etiqueta e mostra a validação do carrinho", async () => {
    const { me } = labeler({
      "/cart": {
        status: 422,
        body: { error: { volumes: [["Peso do pacote 1 não informado"]] } },
      },
    });
    await expect(
      me.addToCart({ ...request, service: "MOTOBOY" }),
    ).rejects.toThrow("Serviço sem etiqueta");
    await expect(me.addToCart(request)).rejects.toThrow(
      "Melhor Envio recusou (carrinho): Peso do pacote 1 não informado",
    );
  });

  it("lê situação e rastreio em GET /orders/{id}", async () => {
    // Resposta do sandbox logo após a compra (o /shipment/tracking ainda dizia pending)
    const { me, calls } = labeler({
      [`/orders/${ID}`]: {
        body: {
          id: ID,
          protocol: "ORD-202612319542",
          status: "released",
          price: 18.4,
          tracking: "QJ49920538BR",
        },
      },
    });
    expect(await me.status(ID)).toEqual({
      status: "paga",
      trackingCode: "QJ49920538BR",
    });
    expect(calls[0].init.method).toBe("GET");
    expect(calls[0].body).toBeUndefined();
  });

  it("traduz as situações; desconhecida é erro", async () => {
    const answer = (status: string) =>
      labeler({ [`/orders/${ID}`]: { body: { status, tracking: null } } }).me;
    expect(await answer("pending").status(ID)).toEqual({
      status: "no_carrinho",
      trackingCode: null,
    });
    expect((await answer("generated").status(ID)).status).toBe("gerada");
    expect((await answer("delivered").status(ID)).status).toBe("postada");
    expect((await answer("expired").status(ID)).status).toBe("cancelada");
    await expect(answer("estranha").status(ID)).rejects.toThrow("desconhecida");
  });

  it("envio inexistente na consulta é falha", async () => {
    const { me } = labeler({
      [`/orders/${ID}`]: {
        status: 404,
        body: { message: "No query results for model [App\\Order]." },
      },
    });
    await expect(me.status(ID)).rejects.toThrow(
      "respondeu 404 em consulta do envio",
    );
  });

  it("paga, gera e imprime a etiqueta", async () => {
    const { me, calls } = labeler({
      "/shipment/checkout": { body: { purchase: { status: "paid" } } },
      "/shipment/generate": { body: { [ID]: { status: true } } },
      "/shipment/print": {
        body: { url: "https://sandbox.melhorenvio.com.br/imprimir/x" },
      },
    });
    await me.checkout(ID);
    await me.generate(ID);
    expect(await me.print(ID)).toBe(
      "https://sandbox.melhorenvio.com.br/imprimir/x",
    );
    expect(calls.map((c) => c.body)).toEqual([
      { orders: [ID] },
      { orders: [ID] },
      { mode: "private", orders: [ID] },
    ]);
  });

  it("pagamento repetido (resposta perdida) não é erro", async () => {
    const { me } = labeler({
      "/shipment/checkout": {
        status: 422,
        body: {
          message: "The given data was invalid.",
          errors: { orders: ["Existe uma ou mais orders que já foram pagas."] },
        },
      },
    });
    await expect(me.checkout(ID)).resolves.toBeUndefined();
  });

  it("saldo insuficiente e falhas de autenticação viram erro", async () => {
    const { me } = labeler({
      "/shipment/checkout": {
        status: 422,
        body: {
          message: "The given data was invalid.",
          errors: { orders: ["Saldo insuficiente."] },
        },
      },
      "/shipment/generate": {
        status: 400,
        body: { message: "Unauthenticated." },
      },
      "/shipment/print": { status: 500, body: null },
    });
    await expect(me.checkout(ID)).rejects.toThrow(
      "Melhor Envio recusou (pagamento): Saldo insuficiente.",
    );
    await expect(me.generate(ID)).rejects.toThrow("respondeu 400 em geração");
    await expect(me.print(ID)).rejects.toThrow("respondeu 500 em impressão");
  });
});
