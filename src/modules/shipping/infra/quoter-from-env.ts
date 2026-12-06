import type { ShippingQuoter } from "../application/ports";
import { createMelhorEnvioQuoter } from "./melhor-envio";
import { tableQuoter } from "./table-quoter";

/**
 * Melhor Envio quando MELHOR_ENVIO_TOKEN existe; tabela local em desenvolvimento;
 * erro em produção sem token. SHIPPING_QUOTER=tabela força a tabela (E2E).
 */
export function quoterFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ShippingQuoter {
  if (env.SHIPPING_QUOTER === "tabela") return tableQuoter;
  if (env.MELHOR_ENVIO_TOKEN) {
    if (!env.MELHOR_ENVIO_USER_AGENT) {
      throw new Error(
        "MELHOR_ENVIO_USER_AGENT não definida (nome do app e e-mail de contato)",
      );
    }
    return createMelhorEnvioQuoter({
      token: env.MELHOR_ENVIO_TOKEN,
      userAgent: env.MELHOR_ENVIO_USER_AGENT,
      baseUrl: env.MELHOR_ENVIO_URL,
    });
  }
  if (env.NODE_ENV === "production") {
    throw new Error("MELHOR_ENVIO_TOKEN não definida em produção");
  }
  return tableQuoter;
}

/** Lê o ambiente só na primeira cotação (o build não precisa das credenciais). */
export function lazyQuoter(create = () => quoterFromEnv()): ShippingQuoter {
  let quoter: ShippingQuoter | undefined;
  return { quote: (request) => (quoter ??= create()).quote(request) };
}
