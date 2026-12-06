import type { Cents } from "@/shared/money";

export const SERVICES = ["PAC", "SEDEX"] as const;
export type ShippingService = (typeof SERVICES)[number];

export const SERVICE_LABELS: Record<ShippingService, string> = {
  PAC: "PAC (Correios)",
  SEDEX: "SEDEX (Correios)",
};

export const isService = (value: string): value is ShippingService =>
  (SERVICES as readonly string[]).includes(value);

/** Cotação crua da transportadora. */
export interface CarrierQuote {
  service: ShippingService;
  priceCents: Cents;
  /** Prazo máximo de entrega, em dias úteis. */
  deliveryDays: number;
}

export interface ShippingOption extends CarrierQuote {
  /** Preço da transportadora antes do frete grátis. */
  carrierPriceCents: Cents;
  free: boolean;
}

/** Frete grátis no serviço mais barato quando os itens (já com desconto) atingem o mínimo. */
export function applyFreeShipping(
  quotes: readonly CarrierQuote[],
  itemsTotalCents: Cents,
  freeShippingMinCents: Cents | null,
): { options: ShippingOption[]; missingForFreeCents: Cents | null } {
  const sorted = [...quotes].sort(
    (a, b) => a.priceCents - b.priceCents || a.deliveryDays - b.deliveryDays,
  );
  const qualifies =
    freeShippingMinCents !== null && itemsTotalCents >= freeShippingMinCents;
  const options = sorted.map((quote, index) => {
    const free = qualifies && index === 0;
    return {
      ...quote,
      carrierPriceCents: quote.priceCents,
      priceCents: free ? 0 : quote.priceCents,
      free,
    };
  });
  return {
    options,
    missingForFreeCents:
      freeShippingMinCents !== null && !qualifies
        ? freeShippingMinCents - itemsTotalCents
        : null,
  };
}
