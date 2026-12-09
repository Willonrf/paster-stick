import pino from "pino";

/**
 * Logs estruturados (JSON, uma linha por evento) no Next.js e no worker.
 * `LOG_LEVEL` muda o nível (padrão info; silent nos testes). Chaves com
 * segredo ou dado pessoal saem como "[omitido]" em qualquer profundidade
 * dos dois primeiros níveis.
 */
const SENSITIVE = [
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "email",
  "document",
  "pixKey",
  "cpf",
];

export const redact = {
  paths: SENSITIVE.flatMap((key) => [key, `*.${key}`]),
  censor: "[omitido]",
};

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.VITEST ? "silent" : "info"),
  base: {
    service: process.env.LOG_SERVICE ?? "web",
    env: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
  },
  redact,
  // Erros com stack, mensagem e causa (pino só serializa `err` por padrão)
  serializers: { error: pino.stdSerializers.err },
});

/** Logger de uma área (`{ module: "payment" }` em cada linha). */
export const loggerFor = (module: string) => logger.child({ module });
