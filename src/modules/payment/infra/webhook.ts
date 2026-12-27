import type { Payment } from "../domain/payment";
import { ORDER_ID } from "./mercado-pago";
import { verifyWebhookSignature } from "./webhook-signature";
import { loggerFor } from "@/shared/log";

const log = loggerFor("webhook");

/**
 * Notificação do Mercado Pago (`/api/webhooks/payment`). Valida a assinatura e
 * o `ts` (replay), e só então consulta a order na API: o corpo do webhook
 * não é fonte de verdade. Devolve o status HTTP da resposta.
 */
export async function handleWebhook(
  request: { url: string; headers: Headers; body: unknown },
  deps: {
    secret: string | undefined;
    sync: (providerPaymentId: string) => Promise<Payment | null>;
    now?: () => Date;
  },
): Promise<number> {
  if (!deps.secret) return 503; // sem segredo configurado não há como validar
  const query = new URL(request.url).searchParams;
  const body = (request.body ?? {}) as {
    type?: unknown;
    data?: { id?: unknown };
  };
  const type = query.get("type") ?? query.get("topic") ?? body.type;
  const dataId = query.get("data.id") ?? query.get("id");
  if (!dataId) return 400;
  const check = verifyWebhookSignature({
    secret: deps.secret,
    signature: request.headers.get("x-signature"),
    requestId: request.headers.get("x-request-id"),
    dataId,
    now: deps.now?.() ?? new Date(),
  });
  log.info(
    {
      topic: typeof type === "string" ? type : null,
      providerPaymentId: dataId,
      valid: check.ok,
    },
    "webhook recebido",
  );
  if (!check.ok) return 401;
  // Só o tópico order (API de Orders); payment legado, chargebacks etc. não mudam o pedido
  if (type !== "order") return 200;
  const orderId = dataId.toUpperCase();
  if (!ORDER_ID.test(orderId)) return 400;
  await deps.sync(orderId);
  return 200;
}
