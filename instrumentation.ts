import type { Instrumentation } from "next";

/**
 * Sentry no servidor do Next.js, só com SENTRY_DSN (sem dados pessoais e sem
 * tracing), com o commit da Vercel como versão. Erros de renderização, Server
 * Actions e rotas chegam por `onRequestError`, que também vai para o log
 * estruturado.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.SENTRY_DSN) {
    const Sentry = await import("@sentry/nextjs");
    const { SENTRY_DATA_COLLECTION, environmentOf, releaseOf, scrubEvent } =
      await import("./src/shared/telemetry");
    Sentry.init({
      dsn: process.env.SENTRY_DSN,
      environment: environmentOf(process.env),
      release: releaseOf(process.env),
      dataCollection: SENTRY_DATA_COLLECTION,
      tracesSampleRate: 0,
      beforeSend: (event) => scrubEvent(event),
    });
  }
}

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logger } = await import("./src/shared/log");
  const { withoutQuery } = await import("./src/shared/telemetry");
  logger.error(
    {
      error,
      // Sem a query string: links de senha nova e de login levam o token nela
      path: withoutQuery(request.path),
      method: request.method,
      // O mesmo id das linhas da requisição (withRequestLog)
      requestId: request.headers["x-vercel-id"] ?? null,
      routePath: context.routePath,
      routeType: context.routeType,
    },
    "erro na requisição",
  );
  if (process.env.SENTRY_DSN) {
    const Sentry = await import("@sentry/nextjs");
    Sentry.captureRequestError(error, request, context);
  }
};
