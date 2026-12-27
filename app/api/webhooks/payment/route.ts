import { handlePaymentWebhook } from "@/modules/payment";
import { clientIp } from "@/shared/http/client-ip";
import { rateLimit } from "@/shared/rate-limit";
import { loggerFor, withRequestLog } from "@/shared/log";

const log = loggerFor("webhook");

/**
 * Notificações do Mercado Pago. Assinatura e `ts` validados, pagamento
 * consultado na API e eventos publicados; erro → 500 e o Mercado Pago reenvia.
 */
export function POST(request: Request) {
  return withRequestLog(request.headers, () => receive(request));
}

async function receive(request: Request) {
  // Antes da assinatura: corpo forjado em massa não chega a consultar a API
  const limited = await rateLimit("webhook", clientIp(request.headers));
  if (!limited.allowed) {
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": String(limited.retryAfterSeconds) },
    });
  }
  const body: unknown = await request.json().catch(() => null);
  try {
    const status = await handlePaymentWebhook({
      url: request.url,
      headers: request.headers,
      body,
    });
    return new Response(null, { status });
  } catch (error) {
    log.error({ error }, "Falha no webhook de pagamento");
    return new Response(null, { status: 500 });
  }
}
