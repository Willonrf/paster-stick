import pino from "pino";
import { OMITTED, SENSITIVE_KEYS } from "./sensitive-keys";
import { environmentOf, releaseOf } from "./telemetry";

/**
 * Logs estruturados (JSON, uma linha por evento) no Next.js e no worker.
 * `LOG_LEVEL` muda o nível (padrão info; silent nos testes). Chaves com
 * segredo ou dado pessoal saem como "[omitido]" em qualquer profundidade
 * dos dois primeiros níveis. `release` (o commit) cruza o log com o Sentry.
 */
export const redact = {
  paths: SENSITIVE_KEYS.flatMap((key) => [key, `*.${key}`]),
  censor: OMITTED,
};

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.VITEST ? "silent" : "info"),
  base: {
    service: process.env.LOG_SERVICE ?? "web",
    env: environmentOf(process.env),
    release: releaseOf(process.env),
  },
  redact,
  // Erros com stack, mensagem e causa (pino só serializa `err` por padrão)
  serializers: { error: pino.stdSerializers.err },
});

/** Logger de uma área (`{ module: "payment" }` em cada linha). */
export const loggerFor = (module: string) => logger.child({ module });
