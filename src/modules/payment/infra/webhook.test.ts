import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import webhookBody from "./fixtures/webhook-order.json";
import { handleWebhook } from "./webhook";
import { verifyWebhookSignature } from "./webhook-signature";

const SECRET = "segredo-do-painel";
const NOW = new Date("2026-12-07T13:10:00Z");

/** Assina como o Mercado Pago: HMAC-SHA256 de id, request-id e ts. */
function sign(dataId: string, requestId: string, ts = String(NOW.getTime())) {
  const v1 = createHmac("sha256", SECRET)
    .update(`id:${dataId};request-id:${requestId};ts:${ts};`)
    .digest("hex");
  return `ts=${ts},v1=${v1}`;
}

describe("verifyWebhookSignature", () => {
  const base = {
    secret: SECRET,
    requestId: "req-1",
    dataId: "ord01m9926p5sxq6ztg2cw840dca1",
    now: NOW,
  };

  it("aceita a assinatura correta (ts em ms ou s)", () => {
    expect(
      verifyWebhookSignature({
        ...base,
        signature: sign("ord01m9926p5sxq6ztg2cw840dca1", "req-1"),
      }),
    ).toEqual({ ok: true });
    const seconds = String(Math.floor(NOW.getTime() / 1000));
    expect(
      verifyWebhookSignature({
        ...base,
        signature: sign("ord01m9926p5sxq6ztg2cw840dca1", "req-1", seconds),
      }),
    ).toEqual({ ok: true });
  });

  it("usa o id em minúsculas quando é alfanumérico", () => {
    expect(
      verifyWebhookSignature({
        ...base,
        dataId: "ABC123",
        signature: sign("abc123", "req-1"),
      }),
    ).toEqual({ ok: true });
  });

  it("recusa assinatura ausente, malformada, adulterada ou antiga", () => {
    const reason = (signature: string | null, now = NOW) => {
      const result = verifyWebhookSignature({ ...base, signature, now });
      return result.ok ? "ok" : result.reason;
    };
    expect(reason(null)).toBe("sem assinatura");
    expect(reason("v1=abc")).toBe("assinatura malformada");
    expect(reason(sign("999", "req-1"))).toBe("assinatura inválida");
    expect(
      reason(
        sign("ord01m9926p5sxq6ztg2cw840dca1", "req-1"),
        new Date(NOW.getTime() + 11 * 60_000),
      ),
    ).toBe("assinatura expirada");
  });
});

describe("handleWebhook", () => {
  const url =
    "https://loja.exemplo/api/webhooks/payment?data.id=ORD01M9926P5SXQ6ZTG2CW840DCA1&type=order";
  const request = (headers: Record<string, string>, target = url) => ({
    url: target,
    headers: new Headers(headers),
    body: webhookBody,
  });
  const signed = {
    "x-signature": sign("ord01m9926p5sxq6ztg2cw840dca1", "req-1"),
    "x-request-id": "req-1",
  };

  it("consulta a API e responde 200 com assinatura válida", async () => {
    const sync = vi.fn(async () => ({}) as never);
    expect(
      await handleWebhook(request(signed), {
        secret: SECRET,
        sync,
        now: () => NOW,
      }),
    ).toBe(200);
    // A consulta usa o id como a API devolve (maiúsculas)
    expect(sync).toHaveBeenCalledWith("ORD01M9926P5SXQ6ZTG2CW840DCA1");
  });

  it("recusa sem segredo, sem id ou com assinatura inválida", async () => {
    const sync = vi.fn();
    const deps = { secret: SECRET, sync, now: () => NOW };
    expect(
      await handleWebhook(request(signed), { ...deps, secret: undefined }),
    ).toBe(503);
    expect(
      await handleWebhook(
        request(signed, "https://loja.exemplo/api/webhooks/payment"),
        deps,
      ),
    ).toBe(400);
    expect(
      await handleWebhook(
        request({ ...signed, "x-request-id": "outro" }),
        deps,
      ),
    ).toBe(401);
    expect(sync).not.toHaveBeenCalled();
  });

  it("ignora outros tópicos (inclusive payment legado) com 200", async () => {
    const sync = vi.fn();
    const other =
      "https://loja.exemplo/api/webhooks/payment?data.id=ORD01M9926P5SXQ6ZTG2CW840DCA1&type=payment";
    expect(
      await handleWebhook(request(signed, other), {
        secret: SECRET,
        sync,
        now: () => NOW,
      }),
    ).toBe(200);
    expect(sync).not.toHaveBeenCalled();
  });
});
