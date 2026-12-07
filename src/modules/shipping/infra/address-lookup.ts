import { z } from "zod";
import type { AddressLookup, FoundAddress } from "../application/ports";

const viaCepSchema = z.union([
  z.object({ erro: z.union([z.literal(true), z.literal("true")]) }),
  z.object({
    cep: z.string(),
    logradouro: z.string(),
    bairro: z.string(),
    localidade: z.string(),
    uf: z.string().length(2),
  }),
]);

/** ViaCEP (gratuito, sem chave): https://viacep.com.br/ws/<cep>/json/ */
export function createViaCepLookup(
  options: {
    fetch?: typeof fetch;
    timeoutMs?: number;
  } = {},
): AddressLookup {
  const doFetch = options.fetch ?? fetch;
  return {
    async find(postalCode) {
      const response = await doFetch(
        `https://viacep.com.br/ws/${postalCode}/json/`,
        {
          headers: { Accept: "application/json" },
          signal: AbortSignal.timeout(options.timeoutMs ?? 3000),
        },
      );
      if (response.status === 400) return null;
      if (!response.ok) throw new Error(`ViaCEP respondeu ${response.status}`);
      const body = viaCepSchema.parse(await response.json());
      if ("erro" in body) return null;
      return {
        postalCode,
        street: body.logradouro,
        district: body.bairro,
        city: body.localidade,
        state: body.uf,
      };
    },
  };
}

/** CEPs conhecidos, sem rede: E2E e medições (SHIPPING_QUOTER=tabela). */
const KNOWN: Record<string, Omit<FoundAddress, "postalCode">> = {
  "01310100": {
    street: "Avenida Paulista",
    district: "Bela Vista",
    city: "São Paulo",
    state: "SP",
  },
};

export const tableAddressLookup: AddressLookup = {
  async find(postalCode) {
    const known = KNOWN[postalCode];
    return known ? { postalCode, ...known } : null;
  },
};

export const addressLookupFromEnv = (
  env: NodeJS.ProcessEnv = process.env,
): AddressLookup =>
  env.SHIPPING_QUOTER === "tabela" ? tableAddressLookup : createViaCepLookup();
