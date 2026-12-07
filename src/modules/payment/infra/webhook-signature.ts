import { createHmac, timingSafeEqual } from "node:crypto";

/** Tolerância para o `ts` da assinatura: mais antigo que isso é replay. */
export const SIGNATURE_TOLERANCE_MS = 10 * 60_000;

/**
 * Confere o header `x-signature` do webhook do Mercado Pago:
 * `ts=<timestamp>,v1=<HMAC-SHA256 hex>` sobre o manifesto
 * `id:<data.id>;request-id:<x-request-id>;ts:<ts>;` com a chave secreta do painel.
 */
export function verifyWebhookSignature(input: {
  secret: string;
  signature: string | null;
  requestId: string | null;
  /** `data.id` da query string (minúsculo se alfanumérico, como manda a documentação). */
  dataId: string;
  now: Date;
  toleranceMs?: number;
}): { ok: true } | { ok: false; reason: string } {
  if (!input.signature) return { ok: false, reason: "sem assinatura" };
  const parts = new Map(
    input.signature.split(",").map((part) => {
      const [key, ...value] = part.trim().split("=");
      return [key, value.join("=")] as const;
    }),
  );
  const ts = parts.get("ts");
  const v1 = parts.get("v1");
  if (!ts || !v1 || !/^\d+$/.test(ts) || !/^[0-9a-f]{64}$/i.test(v1)) {
    return { ok: false, reason: "assinatura malformada" };
  }
  // O ts vem em milissegundos; aceita segundos também
  const tsMs = ts.length > 11 ? Number(ts) : Number(ts) * 1000;
  const tolerance = input.toleranceMs ?? SIGNATURE_TOLERANCE_MS;
  if (Math.abs(input.now.getTime() - tsMs) > tolerance) {
    return { ok: false, reason: "assinatura expirada" };
  }
  const id = /^[a-z0-9]+$/i.test(input.dataId)
    ? input.dataId.toLowerCase()
    : input.dataId;
  let manifest = `id:${id};`;
  if (input.requestId) manifest += `request-id:${input.requestId};`;
  manifest += `ts:${ts};`;
  const expected = createHmac("sha256", input.secret).update(manifest).digest();
  const received = Buffer.from(v1, "hex");
  return timingSafeEqual(expected, received)
    ? { ok: true }
    : { ok: false, reason: "assinatura inválida" };
}
