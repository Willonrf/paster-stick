import type { ShippingQuoter } from "../application/ports";
import type { CarrierQuote } from "../domain/options";

/** Fake para testes: devolve as cotações dadas e guarda os pedidos. */
export function createMemoryQuoter(quotes: CarrierQuote[] | Error) {
  const requests: Parameters<ShippingQuoter["quote"]>[0][] = [];
  const quoter: ShippingQuoter = {
    async quote(request) {
      requests.push(request);
      if (quotes instanceof Error) throw quotes;
      return quotes;
    },
  };
  return { quoter, requests };
}
