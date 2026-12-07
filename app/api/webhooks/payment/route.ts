import { handlePaymentWebhook } from "@/modules/payment";

/**
 * Notificações do Mercado Pago. Assinatura e `ts` validados, pagamento
 * consultado na API e eventos publicados; erro → 500 e o Mercado Pago reenvia.
 */
export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  try {
    const status = await handlePaymentWebhook({
      url: request.url,
      headers: request.headers,
      body,
    });
    return new Response(null, { status });
  } catch (error) {
    console.error("Falha no webhook de pagamento", error);
    return new Response(null, { status: 500 });
  }
}
