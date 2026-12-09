import { getVariantsBySku } from "@/modules/catalog";
import { quotePrice } from "@/modules/pricing";
import { SERVICE_LABELS, isService, quoteShipping } from "@/modules/shipping";
import type {
  CatalogPort,
  PricingPort,
  ShippingPort,
} from "../application/ports";
import { loggerFor } from "@/shared/log";

const log = loggerFor("cart");

// Funções embrulhadas (e não referências diretas): os módulos se carregam em
// ciclo pelo registro de entidades, e a referência seria lida antes de existir.
export const catalogAdapter: CatalogPort = {
  variantsBySku: (skus) => getVariantsBySku(skus),
};

export const pricingAdapter: PricingPort = {
  quote: (input) => quotePrice(input),
};

export const shippingAdapter: ShippingPort = {
  async quote(input) {
    try {
      const quote = await quoteShipping(input);
      return {
        ok: true,
        postalCode: quote.postalCode,
        missingForFreeCents: quote.missingForFreeCents,
        options: quote.options.map((o) => ({
          ...o,
          label: isService(o.service) ? SERVICE_LABELS[o.service] : o.service,
        })),
      };
    } catch (error) {
      // CEP inválido ou sem entrega: a mensagem vai para o cliente
      if (error instanceof Error && error.name === "ShippingError") {
        return { ok: false, message: error.message };
      }
      log.error({ error }, "Falha na cotação de frete");
      return {
        ok: false,
        message:
          "Não foi possível calcular o frete agora. Tente de novo em instantes.",
      };
    }
  },
};
