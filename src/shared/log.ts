import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";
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

/** Campos de correlação (requisição, evento da fila) do trecho em execução. */
export type LogContext = Readonly<Record<string, string | number | null>>;

const context = new AsyncLocalStorage<LogContext>();

/** Contexto de correlação atual (vazio fora de requisição ou entrega da fila). */
export const currentLogContext = (): LogContext => context.getStore() ?? {};

/**
 * Roda `run` com campos de correlação a mais: toda linha de log dentro dele,
 * de qualquer módulo, sai com esses campos (o contrato dos eventos e as
 * assinaturas das funções não mudam).
 */
export function withLogContext<T>(fields: LogContext, run: () => T): T {
  return context.run({ ...currentLogContext(), ...fields }, run);
}

/**
 * `mixin` do pino: uma cópia do contexto, porque o pino grava os campos da
 * linha dentro do objeto devolvido (com o próprio contexto, um campo de uma
 * linha vazaria para as seguintes).
 */
export const logMixin = () => ({ ...currentLogContext() });

/** Id da requisição: o `x-vercel-id` da Vercel ou, sem ele, um UUID novo. */
export function requestIdOf(headers: Headers): string {
  return headers.get("x-vercel-id")?.slice(0, 200) || randomUUID();
}

/** Server Action ou rota com `requestId` em todas as linhas de log. */
export const withRequestLog = <T>(headers: Headers, run: () => T): T =>
  withLogContext({ requestId: requestIdOf(headers) }, run);

export const logger = pino({
  level: process.env.LOG_LEVEL ?? (process.env.VITEST ? "silent" : "info"),
  base: {
    service: process.env.LOG_SERVICE ?? "web",
    env: environmentOf(process.env),
    release: releaseOf(process.env),
  },
  redact,
  mixin: logMixin,
  // Erros com stack, mensagem e causa (pino só serializa `err` por padrão)
  serializers: { error: pino.stdSerializers.err },
});

/** Logger de uma área (`{ module: "payment" }` em cada linha). */
export const loggerFor = (module: string) => logger.child({ module });
