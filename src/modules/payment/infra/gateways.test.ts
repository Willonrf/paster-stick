import { describe, expect, it } from "vitest";
import { gatewayFromEnv, isSimulated } from "./gateway-from-env";
import {
  SIMULATED_CARD_TOKENS,
  createSimulatedGateway,
} from "./simulated-gateway";
import { chargeDetails as details } from "./fixtures/charge-details";

const card = (token: string) => ({
  token,
  paymentMethodId: "visa",
  issuerId: null,
  installments: 1,
  payerEmail: "ana@exemplo.com",
  identification: null,
});

describe("gateway simulado", () => {
  it("repete a resposta para a mesma chave de idempotência", async () => {
    const gateway = createSimulatedGateway();
    const input = {
      idempotencyKey: "pix-1",
      orderId: "pedido-1",
      description: "Pedido #1001",
      amountCents: 1000,
      payerEmail: "ana@exemplo.com",
      expiresAt: new Date(),
      details,
    };
    const first = await gateway.createPix(input);
    expect(first).toMatchObject({ method: "PIX", status: "PENDENTE" });
    expect(first.pixCode).toContain("br.gov.bcb.pix");
    expect(await gateway.createPix(input)).toEqual(first);
    gateway.setStatus(first.providerPaymentId, "APROVADO");
    expect(await gateway.getPayment(first.providerPaymentId)).toMatchObject({
      status: "APROVADO",
      statusDetail: "accredited",
    });
  });

  it("aprova ou recusa o cartão pelo token de teste", async () => {
    const gateway = createSimulatedGateway();
    const pay = (token: string, key: string) =>
      gateway.createCard({
        idempotencyKey: key,
        orderId: "pedido-1",
        description: "",
        amountCents: 1000,
        card: card(token),
        details,
      });
    expect((await pay(SIMULATED_CARD_TOKENS.approved, "a")).status).toBe(
      "APROVADO",
    );
    expect(await pay(SIMULATED_CARD_TOKENS.rejected, "b")).toMatchObject({
      status: "RECUSADO",
      statusDetail: "insufficient_amount",
    });
    await expect(gateway.getPayment("0")).rejects.toThrow("não existe");

    // Cancelamento: o Pix pendente vira CANCELADO; o aprovado não muda
    const pix = await gateway.createPix({
      idempotencyKey: "pix-cancelar",
      orderId: "pedido-1",
      description: "",
      amountCents: 1000,
      payerEmail: "ana@exemplo.com",
      expiresAt: new Date(),
      details,
    });
    expect((await gateway.cancel(pix)).status).toBe("CANCELADO");
    const paid = await pay(SIMULATED_CARD_TOKENS.approved, "a");
    expect((await gateway.cancel(paid)).status).toBe("APROVADO");
    // Cobrança criada em outro processo (Next.js × worker): usa os dados locais
    expect(
      await gateway.cancel({
        providerPaymentId: "ORDSIMOUTRO",
        orderId: "pedido-2",
        method: "PIX",
        amountCents: 500,
      }),
    ).toMatchObject({
      providerPaymentId: "ORDSIMOUTRO",
      orderId: "pedido-2",
      status: "CANCELADO",
      amountCents: 500,
    });
    expect(() => gateway.setStatus("0", "APROVADO")).toThrow("não existe");
  });
});

describe("gatewayFromEnv", () => {
  it("escolhe pelo ambiente", () => {
    expect(
      isSimulated(
        gatewayFromEnv({
          PAYMENT_GATEWAY: "simulado",
          MP_ACCESS_TOKEN: "x",
        } as never),
      ),
    ).toBe(true);
    expect(gatewayFromEnv({ MP_ACCESS_TOKEN: "x" } as never).provider).toBe(
      "mercado_pago",
    );
    expect(
      isSimulated(gatewayFromEnv({ NODE_ENV: "development" } as never)),
    ).toBe(true);
    expect(() => gatewayFromEnv({ NODE_ENV: "production" } as never)).toThrow(
      "MP_ACCESS_TOKEN não definida em produção",
    );
  });

  it("recusa o simulado na produção da Vercel (o Pix simulado daria pedido de graça)", () => {
    expect(() =>
      gatewayFromEnv({
        PAYMENT_GATEWAY: "simulado",
        VERCEL_ENV: "production",
      } as never),
    ).toThrow("não é permitido em produção");
    // Preview e CI (next start) seguem aceitando
    expect(
      isSimulated(
        gatewayFromEnv({
          PAYMENT_GATEWAY: "simulado",
          VERCEL_ENV: "preview",
          NODE_ENV: "production",
        } as never),
      ),
    ).toBe(true);
  });
});
