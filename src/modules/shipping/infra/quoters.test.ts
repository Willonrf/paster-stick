import { describe, expect, it, vi } from "vitest";
import { createMelhorEnvioQuoter } from "./melhor-envio";
import { lazyQuoter, quoterFromEnv } from "./quoter-from-env";
import { tableQuoter } from "./table-quoter";

const request = {
  fromPostalCode: "01310100",
  toPostalCode: "96020360",
  parcel: { widthCm: 16, lengthCm: 20, heightCm: 2, weightKg: 0.07 },
  insuranceCents: 4590,
};

// Formato da resposta da API v2 (docs.melhorenvio.com.br, cálculo de fretes)
const recorded = [
  {
    id: 1,
    name: "PAC",
    price: "25.10",
    custom_price: "23.5",
    discount: "1.60",
    currency: "R$",
    delivery_time: 8,
    delivery_range: { min: 7, max: 8 },
    custom_delivery_time: 9,
    custom_delivery_range: { min: 8, max: 9 },
    company: { id: 1, name: "Correios" },
  },
  {
    id: 2,
    name: "SEDEX",
    price: "41.77",
    custom_price: "41.77",
    delivery_time: 3,
    custom_delivery_time: 3,
    company: { id: 1, name: "Correios" },
  },
  { id: 17, name: "Mini Envios", error: "Serviço indisponível para o trecho." },
];

describe("Melhor Envio", () => {
  it("envia a cotação no formato da API e lê o preço configurado", async () => {
    const fetchMock = vi.fn(
      async () => new Response(JSON.stringify(recorded), { status: 200 }),
    );
    const quoter = createMelhorEnvioQuoter({
      token: "tok",
      userAgent: "Paster Stick (contato@exemplo.com)",
      baseUrl: "https://sandbox.melhorenvio.com.br/",
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(await quoter.quote(request)).toEqual([
      { service: "PAC", priceCents: 2350, deliveryDays: 9 },
      { service: "SEDEX", priceCents: 4177, deliveryDays: 3 },
    ]);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe(
      "https://sandbox.melhorenvio.com.br/api/v2/me/shipment/calculate",
    );
    expect(init.headers).toMatchObject({
      Authorization: "Bearer tok",
      "User-Agent": "Paster Stick (contato@exemplo.com)",
      Accept: "application/json",
    });
    expect(JSON.parse(init.body as string)).toEqual({
      from: { postal_code: "01310100" },
      to: { postal_code: "96020360" },
      products: [
        {
          id: "adesivos",
          width: 16,
          height: 2,
          length: 20,
          weight: 0.07,
          insurance_value: 45.9,
          quantity: 1,
        },
      ],
      options: { receipt: false, own_hand: false },
      services: "1,2",
    });
  });

  it("falha em resposta de erro ou fora do formato", async () => {
    const quoterFor = (response: Response) =>
      createMelhorEnvioQuoter({
        token: "tok",
        userAgent: "x",
        fetch: (async () => response) as unknown as typeof fetch,
      });
    await expect(
      quoterFor(new Response("{}", { status: 401 })).quote(request),
    ).rejects.toThrow("401");
    await expect(
      quoterFor(new Response(JSON.stringify([{ id: 1, price: 12 }]))).quote(
        request,
      ),
    ).rejects.toThrow();
  });

  it("CEP de destino inexistente vira erro de entrada (422 gravado)", async () => {
    const quoterFor = (body: unknown) =>
      createMelhorEnvioQuoter({
        token: "tok",
        userAgent: "x",
        fetch: (async () =>
          new Response(JSON.stringify(body), {
            status: 422,
          })) as unknown as typeof fetch,
      });
    await expect(
      quoterFor({
        errors: { postal_code: ["O campo cep_destino está invalido"] },
        message: "The given data was invalid.",
      }).quote(request),
    ).rejects.toMatchObject({
      name: "ShippingError",
      message: "CEP não encontrado. Confira o número digitado.",
    });
    // Outros 422 (ex.: origem) seguem como falha técnica
    await expect(
      quoterFor({ errors: { from: ["inválido"] } }).quote(request),
    ).rejects.toMatchObject({
      name: "Error",
      message: expect.stringContaining("422"),
    });
  });
});

describe("escolha do cotador", () => {
  it("usa a tabela em desenvolvimento e quando forçada", () => {
    expect(quoterFromEnv({ NODE_ENV: "development" } as never)).toBe(
      tableQuoter,
    );
    expect(
      quoterFromEnv({
        NODE_ENV: "production",
        SHIPPING_QUOTER: "tabela",
      } as never),
    ).toBe(tableQuoter);
  });

  it("exige token em produção e User-Agent com o token", () => {
    expect(() => quoterFromEnv({ NODE_ENV: "production" } as never)).toThrow(
      "MELHOR_ENVIO_TOKEN",
    );
    expect(() =>
      quoterFromEnv({
        NODE_ENV: "production",
        MELHOR_ENVIO_TOKEN: "t",
      } as never),
    ).toThrow("MELHOR_ENVIO_USER_AGENT");
    expect(
      quoterFromEnv({
        NODE_ENV: "production",
        MELHOR_ENVIO_TOKEN: "t",
        MELHOR_ENVIO_USER_AGENT: "app",
      } as never),
    ).not.toBe(tableQuoter);
  });

  it("cria o cotador só na primeira cotação", async () => {
    const create = vi.fn(() => tableQuoter);
    const quoter = lazyQuoter(create);
    expect(create).not.toHaveBeenCalled();
    await quoter.quote(request);
    await quoter.quote(request);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("a tabela cobra mais e demora mais para longe", async () => {
    const near = await tableQuoter.quote({
      ...request,
      toPostalCode: "01001000",
    });
    const far = await tableQuoter.quote(request);
    expect(far[0].priceCents).toBeGreaterThan(near[0].priceCents);
    expect(far[0].deliveryDays).toBeGreaterThan(near[0].deliveryDays);
    expect(far.map((q) => q.service)).toEqual(["PAC", "SEDEX"]);
  });
});
