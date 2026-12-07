import { z } from "zod";
import type { ShippingQuoter } from "../application/ports";
import { ShippingError } from "../domain/errors";
import type { CarrierQuote, ShippingService } from "../domain/options";

/** IDs dos serviços na API v2 do Melhor Envio (não compare pelo nome). */
export const MELHOR_ENVIO_SERVICES: Record<number, ShippingService> = {
  1: "PAC",
  2: "SEDEX",
};

export const MELHOR_ENVIO_SANDBOX = "https://sandbox.melhorenvio.com.br";

const money = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/)
  .transform((value) => {
    const [reais, centavos = ""] = value.split(".");
    return Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
  });

const range = z.object({ min: z.number(), max: z.number() });

/** Um item por serviço; serviço indisponível vem com `error` e sem preço. */
const responseSchema = z.array(
  z.object({
    id: z.number(),
    error: z.string().optional(),
    price: money.optional(),
    custom_price: money.optional(),
    delivery_time: z.number().optional(),
    custom_delivery_time: z.number().optional(),
    custom_delivery_range: range.optional(),
  }),
);

/** 422 da API: `errors.postal_code` com "cep_destino" = CEP de destino inexistente. */
const validationSchema = z.object({
  errors: z.object({ postal_code: z.array(z.string()) }),
});

/** Reais com duas casas, como a API espera ("12.34"). */
const toReais = (cents: number) => Number((cents / 100).toFixed(2));

export function createMelhorEnvioQuoter(options: {
  token: string;
  /** Nome da aplicação e e-mail de contato, exigidos pelo Melhor Envio. */
  userAgent: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): ShippingQuoter {
  const baseUrl = (options.baseUrl ?? MELHOR_ENVIO_SANDBOX).replace(/\/$/, "");
  const doFetch = options.fetch ?? fetch;

  return {
    async quote({ fromPostalCode, toPostalCode, parcel, insuranceCents }) {
      const response = await doFetch(
        `${baseUrl}/api/v2/me/shipment/calculate`,
        {
          method: "POST",
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${options.token}`,
            "User-Agent": options.userAgent,
          },
          body: JSON.stringify({
            from: { postal_code: fromPostalCode },
            to: { postal_code: toPostalCode },
            products: [
              {
                id: "adesivos",
                width: parcel.widthCm,
                height: parcel.heightCm,
                length: parcel.lengthCm,
                weight: parcel.weightKg,
                insurance_value: toReais(insuranceCents),
                quantity: 1,
              },
            ],
            options: { receipt: false, own_hand: false },
            services: Object.keys(MELHOR_ENVIO_SERVICES).join(","),
          }),
          signal: AbortSignal.timeout(options.timeoutMs ?? 8000),
        },
      );
      if (response.status === 422) {
        const body = validationSchema.safeParse(
          await response.json().catch(() => null),
        );
        if (
          body.success &&
          body.data.errors.postal_code.some((m) => m.includes("destino"))
        ) {
          throw new ShippingError(
            "CEP não encontrado. Confira o número digitado.",
          );
        }
      }
      if (!response.ok) {
        throw new Error(`Melhor Envio respondeu ${response.status}`);
      }
      const quotes: CarrierQuote[] = [];
      for (const item of responseSchema.parse(await response.json())) {
        const service = MELHOR_ENVIO_SERVICES[item.id];
        const priceCents = item.custom_price ?? item.price;
        const deliveryDays =
          item.custom_delivery_range?.max ??
          item.custom_delivery_time ??
          item.delivery_time;
        if (
          !service ||
          item.error ||
          priceCents === undefined ||
          !deliveryDays
        ) {
          continue;
        }
        quotes.push({ service, priceCents, deliveryDays });
      }
      return quotes;
    },
  };
}
