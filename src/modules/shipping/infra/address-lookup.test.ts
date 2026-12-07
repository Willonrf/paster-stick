import { describe, expect, it, vi } from "vitest";
import {
  addressLookupFromEnv,
  createViaCepLookup,
  tableAddressLookup,
} from "./address-lookup";

const respond = (status: number, body: unknown) =>
  vi.fn<typeof fetch>(
    async () => new Response(JSON.stringify(body), { status }),
  );

describe("createViaCepLookup", () => {
  it("lê o endereço da resposta do ViaCEP", async () => {
    const fetch = respond(200, {
      cep: "01310-100",
      logradouro: "Avenida Paulista",
      complemento: "de 612 a 1510 - lado par",
      bairro: "Bela Vista",
      localidade: "São Paulo",
      uf: "SP",
      ibge: "3550308",
    });
    expect(await createViaCepLookup({ fetch }).find("01310100")).toEqual({
      postalCode: "01310100",
      street: "Avenida Paulista",
      district: "Bela Vista",
      city: "São Paulo",
      state: "SP",
    });
    expect(fetch.mock.calls[0][0]).toBe(
      "https://viacep.com.br/ws/01310100/json/",
    );
  });

  it("CEP inexistente devolve null; falha da API vira erro", async () => {
    expect(
      await createViaCepLookup({ fetch: respond(200, { erro: "true" }) }).find(
        "99999999",
      ),
    ).toBeNull();
    expect(
      await createViaCepLookup({ fetch: respond(400, {}) }).find("1"),
    ).toBeNull();
    await expect(
      createViaCepLookup({ fetch: respond(503, {}) }).find("01310100"),
    ).rejects.toThrow("ViaCEP respondeu 503");
  });
});

describe("tableAddressLookup", () => {
  it("conhece só os CEPs da tabela e é escolhida no E2E", async () => {
    expect(await tableAddressLookup.find("01310100")).toMatchObject({
      city: "São Paulo",
    });
    expect(await tableAddressLookup.find("96020360")).toBeNull();
    expect(addressLookupFromEnv({ SHIPPING_QUOTER: "tabela" } as never)).toBe(
      tableAddressLookup,
    );
    expect(addressLookupFromEnv({} as never)).not.toBe(tableAddressLookup);
  });
});
