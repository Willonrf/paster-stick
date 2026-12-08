import type { PaymentGateway } from "../application/ports";
import { createMercadoPagoGateway } from "./mercado-pago";
import {
  createSimulatedGateway,
  type SimulatedGateway,
} from "./simulated-gateway";

/**
 * Mercado Pago quando MP_ACCESS_TOKEN existe; simulado em desenvolvimento;
 * erro em produção sem token. PAYMENT_GATEWAY=simulado força o simulado (E2E).
 */
export function gatewayFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): PaymentGateway | SimulatedGateway {
  if (env.PAYMENT_GATEWAY === "simulado") {
    // O simulado tem "Simular Pix pago": em produção daria pedidos de graça
    if (env.VERCEL_ENV === "production") {
      throw new Error("PAYMENT_GATEWAY=simulado não é permitido em produção");
    }
    return createSimulatedGateway();
  }
  if (env.MP_ACCESS_TOKEN) {
    return createMercadoPagoGateway({ accessToken: env.MP_ACCESS_TOKEN });
  }
  if (env.NODE_ENV === "production") {
    throw new Error("MP_ACCESS_TOKEN não definida em produção");
  }
  return createSimulatedGateway();
}

const globalForGateway = globalThis as unknown as {
  paymentGateway?: PaymentGateway | SimulatedGateway;
};

/**
 * Gateway único do processo, criado na primeira cobrança (o build não precisa
 * das credenciais) e mantido entre recargas do Next.js: o simulado guarda os
 * pagamentos em memória.
 */
export function currentGateway() {
  globalForGateway.paymentGateway ??= gatewayFromEnv();
  return globalForGateway.paymentGateway;
}

export const isSimulated = (
  gateway: PaymentGateway,
): gateway is SimulatedGateway => gateway.provider === "simulado";

/** O gateway é criado sob demanda; esta porta só repassa as chamadas. */
export const lazyGateway: PaymentGateway = {
  get provider() {
    return currentGateway().provider;
  },
  createPix: (input) => currentGateway().createPix(input),
  createCard: (input) => currentGateway().createCard(input),
  getPayment: (id) => currentGateway().getPayment(id),
  cancel: (payment) => currentGateway().cancel(payment),
  refund: (payment) => currentGateway().refund(payment),
};
