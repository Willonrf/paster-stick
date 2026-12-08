import { z } from "zod";
import type {
  LabelParty,
  LabelRequest,
  RemoteLabelStatus,
  ShippingLabeler,
} from "../application/ports";
import { ShippingError } from "../domain/errors";
import { MELHOR_ENVIO_SANDBOX, MELHOR_ENVIO_SERVICES } from "./melhor-envio";

const SERVICE_IDS = Object.fromEntries(
  Object.entries(MELHOR_ENVIO_SERVICES).map(([id, name]) => [name, Number(id)]),
);

/** Centavos → reais com duas casas, como a API espera. */
const reais = (cents: number) => Number((cents / 100).toFixed(2));

/** Preço da API (número em reais, ex.: 25.35) → centavos, sem conta com float. */
export function priceToCents(value: number | string): number {
  const text = typeof value === "number" ? value.toFixed(2) : value;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) throw new Error(`Preço inválido do Melhor Envio: ${value}`);
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

const STATUS: Record<string, RemoteLabelStatus> = {
  pending: "no_carrinho",
  released: "paga",
  generated: "gerada",
  posted: "postada",
  delivered: "postada",
  canceled: "cancelada",
  expired: "cancelada",
};

const cartResponse = z.object({
  id: z.string().min(36),
  price: z.union([z.number(), z.string()]),
});
/** GET /orders/{id}: no sandbox, /shipment/tracking ficou para trás (pending sem rastreio). */
const orderResponse = z.object({
  status: z.string(),
  tracking: z.string().nullable().optional(),
});
const printResponse = z.object({ url: z.url() });

const party = (p: LabelParty) => ({
  name: p.name,
  phone: p.phone ?? "",
  email: p.email,
  document: p.kind === "pessoa" ? p.document : "",
  ...(p.kind === "empresa" && { company_document: p.document }),
  state_register: p.stateRegister ?? (p.kind === "pessoa" ? "" : "ISENTO"),
  address: p.street,
  complement: p.complement ?? "",
  number: p.number,
  district: p.district,
  city: p.city,
  country_id: "BR",
  postal_code: p.postalCode,
  state_abbr: p.state,
});

/** Mensagens de validação do Melhor Envio (`errors` ou, no carrinho, `error`). */
function validationMessages(body: unknown): string[] {
  const b = body as { errors?: unknown; error?: unknown; message?: unknown };
  const source = (b?.errors ?? b?.error) as Record<string, unknown> | undefined;
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") out.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(source);
  if (out.length === 0 && typeof b?.message === "string") out.push(b.message);
  return out;
}

/**
 * Compra de etiquetas pela API v2 do Melhor Envio: carrinho → checkout
 * (saldo da carteira) → geração → impressão; situação e rastreio vêm de
 * GET /orders/{id}. Escopos do token: cart-write, shipping-checkout,
 * shipping-generate, shipping-print, orders-read (além do shipping-calculate).
 */
export function createMelhorEnvioLabeler(options: {
  token: string;
  userAgent: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}): ShippingLabeler {
  const baseUrl = (options.baseUrl ?? MELHOR_ENVIO_SANDBOX).replace(/\/$/, "");
  const doFetch = options.fetch ?? fetch;

  async function call(path: string, body?: unknown) {
    const response = await doFetch(`${baseUrl}/api/v2/me${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        Authorization: `Bearer ${options.token}`,
        "User-Agent": options.userAgent,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
    });
    const json = await response.json().catch(() => null);
    return { status: response.status, ok: response.ok, json };
  }

  function fail(
    step: string,
    result: { status: number; json: unknown },
  ): never {
    if (result.status === 422 || result.status === 400) {
      const messages = validationMessages(result.json);
      if (messages.length > 0 && !messages.includes("Unauthenticated.")) {
        throw new ShippingError(
          `Melhor Envio recusou (${step}): ${messages.join(" ")}`,
        );
      }
    }
    throw new Error(`Melhor Envio respondeu ${result.status} em ${step}`);
  }

  return {
    provider: "melhor_envio",

    async addToCart(request: LabelRequest) {
      const service = SERVICE_IDS[request.service];
      if (!service)
        throw new ShippingError(`Serviço sem etiqueta: ${request.service}`);
      const result = await call("/cart", {
        service,
        from: party(request.from),
        to: party(request.to),
        products: request.products.map((p) => ({
          name: p.name,
          quantity: p.quantity,
          unitary_value: reais(p.unitCents),
        })),
        volumes: [
          {
            height: request.parcel.heightCm,
            width: request.parcel.widthCm,
            length: request.parcel.lengthCm,
            weight: request.parcel.weightKg,
          },
        ],
        options: {
          insurance_value: reais(request.insuranceCents),
          receipt: false,
          own_hand: false,
          reverse: false,
          non_commercial: false,
          invoice: { key: request.invoiceKey },
          platform: "Paster Stick",
          reminder: request.reminder,
          tags: [{ tag: request.reminder, url: null }],
        },
      });
      if (!result.ok) fail("carrinho", result);
      const cart = cartResponse.parse(result.json);
      return {
        providerShipmentId: cart.id,
        priceCents: priceToCents(cart.price),
      };
    },

    async status(id) {
      const result = await call(`/orders/${encodeURIComponent(id)}`);
      if (!result.ok) fail("consulta do envio", result);
      const entry = orderResponse.parse(result.json);
      const status = entry && STATUS[entry.status];
      if (!status) {
        throw new Error(
          `Situação desconhecida do envio ${id}: ${entry?.status}`,
        );
      }
      return { status, trackingCode: entry.tracking || null };
    },

    async checkout(id) {
      const result = await call("/shipment/checkout", { orders: [id] });
      if (result.ok) return;
      // Pago numa tentativa anterior cuja resposta se perdeu: segue
      if (
        validationMessages(result.json).some((m) =>
          m.includes("já foram pagas"),
        )
      ) {
        return;
      }
      fail("pagamento", result);
    },

    async generate(id) {
      const result = await call("/shipment/generate", { orders: [id] });
      if (!result.ok) fail("geração", result);
    },

    async print(id) {
      const result = await call("/shipment/print", {
        mode: "private",
        orders: [id],
      });
      if (!result.ok) fail("impressão", result);
      return printResponse.parse(result.json).url;
    },
  };
}
