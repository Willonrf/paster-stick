import type { ShippingLabeler } from "../application/ports";
import { ShippingError } from "../domain/errors";
import { MELHOR_ENVIO_SANDBOX } from "./melhor-envio";
import { createMelhorEnvioLabeler } from "./melhor-envio-labeler";
import { createSimulatedLabeler } from "./simulated-labeler";

/** Onde a compra de etiquetas acontece (mostrado na confirmação do /adm). */
export type LabelMode = "simulado" | "sandbox" | "producao" | "bloqueado";

const isSandbox = (url: string | undefined) =>
  !url || url.replace(/\/$/, "") === MELHOR_ENVIO_SANDBOX;

/**
 * Comprar etiqueta gasta saldo de verdade: com MELHOR_ENVIO_URL de produção,
 * só no deploy de produção (VERCEL_ENV=production). Fora dele, a compra fica
 * bloqueada (a cotação continua funcionando). Sem token, ou com
 * SHIPPING_QUOTER=tabela, a etiqueta é simulada (proibido em produção).
 */
export function labelMode(env: NodeJS.ProcessEnv = process.env): LabelMode {
  const production = env.VERCEL_ENV === "production";
  if (env.SHIPPING_QUOTER === "tabela" || !env.MELHOR_ENVIO_TOKEN) {
    return production ? "bloqueado" : "simulado";
  }
  if (isSandbox(env.MELHOR_ENVIO_URL))
    return production ? "bloqueado" : "sandbox";
  return production ? "producao" : "bloqueado";
}

const blocked: ShippingLabeler = {
  provider: "melhor_envio",
  addToCart: () => Promise.reject(blockedError()),
  status: () => Promise.reject(blockedError()),
  checkout: () => Promise.reject(blockedError()),
  generate: () => Promise.reject(blockedError()),
  print: () => Promise.reject(blockedError()),
};

function blockedError() {
  return new ShippingError(
    "Compra de etiquetas bloqueada neste ambiente: o Melhor Envio de produção só compra no deploy de produção (e lá o sandbox não vale). Ajuste MELHOR_ENVIO_URL e o token.",
  );
}

export function labelerFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): ShippingLabeler {
  switch (labelMode(env)) {
    case "simulado":
      return createSimulatedLabeler();
    case "bloqueado":
      return blocked;
    default:
      if (!env.MELHOR_ENVIO_USER_AGENT) {
        throw new Error(
          "MELHOR_ENVIO_USER_AGENT não definida (nome do app e e-mail de contato)",
        );
      }
      return createMelhorEnvioLabeler({
        token: env.MELHOR_ENVIO_TOKEN!,
        userAgent: env.MELHOR_ENVIO_USER_AGENT,
        baseUrl: env.MELHOR_ENVIO_URL,
      });
  }
}

/** Criado na primeira compra (o build não precisa das credenciais). */
export function lazyLabeler(create = () => labelerFromEnv()): ShippingLabeler {
  let labeler: ShippingLabeler | undefined;
  const get = () => (labeler ??= create());
  return {
    get provider() {
      return get().provider;
    },
    addToCart: (r) => get().addToCart(r),
    status: (id) => get().status(id),
    checkout: (id) => get().checkout(id),
    generate: (id) => get().generate(id),
    print: (id) => get().print(id),
  };
}
