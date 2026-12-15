import { z } from "zod";
import type {
  ChargeDetails,
  GatewayPayment,
  PaymentGateway,
} from "../application/ports";
import { isDebitCard, type PaymentStatus } from "../domain/payment";

export const MERCADO_PAGO_API = "https://api.mercadopago.com";

/** Status da order do Mercado Pago → status do pagamento no domínio. */
export function mapStatus(status: string): PaymentStatus {
  switch (status) {
    case "processed":
      return "APROVADO";
    case "failed":
      return "RECUSADO";
    case "canceled":
    case "expired":
      return "CANCELADO";
    case "refunded":
      return "REEMBOLSADO";
    case "charged_back":
      return "ESTORNADO";
    default: // created, processing, action_required
      return "PENDENTE";
  }
}

const orderSchema = z.object({
  id: z.string(),
  status: z.string(),
  status_detail: z.string().nullish(),
  external_reference: z.string(),
  total_amount: z.string(),
  transactions: z.object({
    payments: z
      .array(
        z.object({
          status_detail: z.string().nullish(),
          date_of_expiration: z.string().nullish(),
          payment_method: z.object({
            id: z.string(),
            type: z.string(),
            installments: z.number().nullish(),
            qr_code: z.string().nullish(),
          }),
        }),
      )
      .min(1),
  }),
});

/** Centavos a partir do valor em reais que a API manda como texto ("19.94"). */
export function toCents(amount: string): number {
  if (!/^\d+(\.\d{1,2})?$/.test(amount)) {
    throw new Error(`Valor inválido: ${amount}`);
  }
  const [reais, centavos = ""] = amount.split(".");
  return Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
}

/** Valor em reais com duas casas, como a API de Orders exige. */
export const toReais = (cents: number) =>
  `${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, "0")}`;

export function toGatewayPayment(body: unknown): GatewayPayment {
  const order = orderSchema.parse(body);
  const payment = order.transactions.payments[0];
  const isPix = payment.payment_method.id === "pix";
  return {
    providerPaymentId: order.id,
    orderId: order.external_reference,
    method: isPix ? "PIX" : "CARTAO",
    status: mapStatus(order.status),
    // O detalhe da transação explica a recusa (rejected_by_issuer…); o da order é genérico
    statusDetail: payment.status_detail ?? order.status_detail ?? null,
    amountCents: toCents(order.total_amount),
    installments: isPix ? null : (payment.payment_method.installments ?? 1),
    pixCode: payment.payment_method.qr_code ?? null,
    expiresAt: payment.date_of_expiration
      ? new Date(payment.date_of_expiration)
      : null,
    raw: body as object,
  };
}

/** Duração ISO 8601 até o prazo (mínimo de 1 minuto), para o `expiration_time`. */
export function expirationTime(expiresAt: Date, now: Date): string {
  const minutes = Math.max(
    1,
    Math.floor((expiresAt.getTime() - now.getTime()) / 60_000),
  );
  return `PT${minutes}M`;
}

/** Limite do `items[].external_code` na API de Orders (SKUs longos são cortados). */
const EXTERNAL_CODE_MAX = 30;

/** Nome que aparece na fatura do cartão do cliente. */
export const STATEMENT_DESCRIPTOR = "PASTERSTICK";

/**
 * Itens da order: os do pedido, o frete e o desconto (negativo). A API exige
 * que a soma feche o total; se não fechar, os itens não vão (a cobrança vale mais).
 */
export function orderItems(details: ChargeDetails, amountCents: number) {
  const items = [
    ...details.items.map((item) => ({
      title: item.title,
      description: item.description,
      external_code: item.code.slice(0, EXTERNAL_CODE_MAX),
      category_id: "others",
      type: "physical",
      quantity: item.quantity,
      cents: item.unitPriceCents,
    })),
    ...(details.shipping.cents > 0
      ? [
          {
            title: details.shipping.label,
            external_code: "FRETE",
            quantity: 1,
            cents: details.shipping.cents,
          },
        ]
      : []),
    ...(details.discountCents > 0
      ? [
          {
            title: "Desconto",
            external_code: "DESCONTO",
            quantity: 1,
            cents: -details.discountCents,
          },
        ]
      : []),
  ];
  const sum = items.reduce((total, i) => total + i.cents * i.quantity, 0);
  if (sum !== amountCents) return undefined;
  return items.map(({ cents, ...item }) => ({
    ...item,
    unit_price: cents < 0 ? `-${toReais(-cents)}` : toReais(cents),
  }));
}

/** Comprador, entrega e itens: aprovação (antifraude) e qualidade da integração. */
export function orderDetails(details: ChargeDetails, amountCents: number) {
  const a = details.address;
  const address = {
    zip_code: a.postalCode,
    street_name: a.street,
    street_number: a.number,
    neighborhood: a.district,
    city: a.city,
    state: a.state,
    ...(a.complement && { complement: a.complement }),
  };
  const items = orderItems(details, amountCents);
  return {
    payer: {
      first_name: details.payer.firstName,
      ...(details.payer.lastName && { last_name: details.payer.lastName }),
      ...(details.payer.document && {
        identification: { type: "CPF", number: details.payer.document },
      }),
      ...(details.payer.phone && {
        phone: {
          area_code: details.payer.phone.slice(0, 2),
          number: details.payer.phone.slice(2),
        },
      }),
      address,
    },
    shipment: { address },
    ...(items && { items }),
    // Na API de Orders as chaves do additional_info são planas ("payer.…")
    ...(details.payer.registeredAt && {
      additional_info: {
        "payer.registration_date": details.payer.registeredAt.toISOString(),
      },
    }),
  };
}

/** Id de order do Mercado Pago (ORD…), único formato aceito na consulta. */
export const ORDER_ID = /^ORD[A-Z0-9]+$/;

/**
 * Adapter da API de Orders do Mercado Pago (`/v1/orders`), via fetch: como no
 * Melhor Envio, sem SDK, testável com respostas gravadas. Aplicações novas de
 * Checkout Transparente só aceitam esta API (a de `/v1/payments` responde 401
 * "Unauthorized use of live credentials"). O webhook é configurado no painel.
 */
export function createMercadoPagoGateway(options: {
  accessToken: string;
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
  now?: () => Date;
}): PaymentGateway {
  const baseUrl = (options.baseUrl ?? MERCADO_PAGO_API).replace(/\/$/, "");
  const doFetch = options.fetch ?? fetch;
  const now = options.now ?? (() => new Date());

  async function call(
    path: string,
    init: {
      method: "GET" | "POST";
      body?: object;
      idempotencyKey?: string;
      deviceId?: string | null;
      /** 409 (ex.: order já cancelada): responde com outra consulta. */
      onConflict?: () => Promise<GatewayPayment>;
      /** Resposta de sucesso que não é a order inteira: consulta depois. */
      onSuccess?: () => Promise<GatewayPayment>;
    },
  ): Promise<GatewayPayment> {
    const response = await doFetch(`${baseUrl}${path}`, {
      method: init.method,
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${options.accessToken}`,
        ...(init.body && { "Content-Type": "application/json" }),
        ...(init.idempotencyKey && {
          "X-Idempotency-Key": init.idempotencyKey,
        }),
        // Device ID do security.js: identifica o aparelho para o antifraude
        ...(init.deviceId && { "X-meli-session-id": init.deviceId }),
      },
      body: init.body && JSON.stringify(init.body),
      signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
    });
    if (response.ok) {
      if (init.onSuccess) return init.onSuccess();
      return toGatewayPayment(await response.json());
    }
    if (response.status === 409 && init.onConflict) return init.onConflict();
    const detail = await response.text().catch(() => "");
    // Cartão recusado: 402 com a order (status failed) em `data`
    if (response.status === 402) {
      const data = (JSON.parse(detail || "{}") as { data?: unknown }).data;
      if (data) return toGatewayPayment(data);
    }
    throw new Error(
      `Mercado Pago respondeu ${response.status}: ${detail.slice(0, 300)}`,
    );
  }

  const common = (input: {
    orderId: string;
    description: string;
    amountCents: number;
  }) => ({
    type: "online",
    processing_mode: "automatic",
    external_reference: input.orderId,
    description: input.description,
    total_amount: toReais(input.amountCents),
  });

  function getPayment(id: string) {
    if (!ORDER_ID.test(id)) throw new Error(`Id de pagamento inválido: ${id}`);
    return call(`/v1/orders/${id}`, { method: "GET" });
  }

  return {
    provider: "mercado_pago",
    createPix: (input) => {
      const extra = orderDetails(input.details, input.amountCents);
      return call("/v1/orders", {
        method: "POST",
        idempotencyKey: input.idempotencyKey,
        deviceId: input.details.deviceId,
        body: {
          ...common(input),
          ...extra,
          expiration_time: expirationTime(input.expiresAt, now()),
          payer: { email: input.payerEmail, ...extra.payer },
          transactions: {
            payments: [
              {
                amount: toReais(input.amountCents),
                payment_method: { id: "pix", type: "bank_transfer" },
              },
            ],
          },
        },
      });
    },
    createCard: ({ card, ...input }) => {
      const extra = orderDetails(input.details, input.amountCents);
      return call("/v1/orders", {
        method: "POST",
        idempotencyKey: input.idempotencyKey,
        deviceId: input.details.deviceId,
        body: {
          ...common(input),
          ...extra,
          payer: {
            email: card.payerEmail,
            ...extra.payer,
            ...(card.identification && {
              identification: card.identification,
            }),
          },
          transactions: {
            payments: [
              {
                amount: toReais(input.amountCents),
                payment_method: {
                  id: card.paymentMethodId,
                  type: isDebitCard(card.paymentMethodId, card.paymentTypeId)
                    ? "debit_card"
                    : "credit_card",
                  token: card.token,
                  installments: card.installments,
                  statement_descriptor: STATEMENT_DESCRIPTOR,
                },
              },
            ],
          },
        },
      });
    },
    getPayment,
    // Total (sem `transactions`). A resposta traz só um resumo (id, status e
    // transactions.refunds), e o 409 (order_already_refunded ou reembolso em
    // andamento) não traz a order: nos dois casos vale a consulta, a API é a
    // fonte da verdade. Gravado no sandbox em 08/12/2026 (fixtures/order-refund-*).
    refund: ({ providerPaymentId: id }) => {
      if (!ORDER_ID.test(id))
        throw new Error(`Id de pagamento inválido: ${id}`);
      return call(`/v1/orders/${id}/refund`, {
        method: "POST",
        idempotencyKey: `refund-${id}`,
        onSuccess: () => getPayment(id),
        onConflict: () => getPayment(id),
      });
    },
    // Já cancelada (409 order_already_canceled) ou paga nesse meio-tempo: vale a consulta
    cancel: ({ providerPaymentId: id }) => {
      if (!ORDER_ID.test(id))
        throw new Error(`Id de pagamento inválido: ${id}`);
      return call(`/v1/orders/${id}/cancel`, {
        method: "POST",
        idempotencyKey: `cancel-${id}`,
        onConflict: () => getPayment(id),
      });
    },
  };
}
