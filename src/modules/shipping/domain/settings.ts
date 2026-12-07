import { assertCents, type Cents } from "@/shared/money";
import { ShippingError } from "./errors";
import { normalizePostalCode } from "./postal-code";

export interface ShippingSettings {
  /** CEP de onde saem os pacotes; sem ele não há cotação. */
  originPostalCode: string | null;
  /** Itens a partir deste valor ganham o frete mais barato; null desliga. */
  freeShippingMinCents: Cents | null;
}

export const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  originPostalCode: null,
  freeShippingMinCents: null,
};

export function assertShippingSettings(settings: ShippingSettings): void {
  if (
    settings.originPostalCode !== null &&
    normalizePostalCode(settings.originPostalCode) !== settings.originPostalCode
  ) {
    throw new ShippingError("CEP de origem inválido.");
  }
  if (settings.freeShippingMinCents !== null) {
    assertCents(settings.freeShippingMinCents);
    if (settings.freeShippingMinCents < 1) {
      throw new ShippingError(
        "O mínimo do frete grátis deve ser maior que zero.",
      );
    }
  }
}
