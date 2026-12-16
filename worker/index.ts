import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import * as Sentry from "@sentry/node";
import { purgeAbandonedCarts } from "@/modules/cart";
import { purgeExpiredAuthData } from "@/modules/identity";
import { expireOverdueOrders } from "@/modules/ordering";
import { releaseDueCommissions } from "@/modules/payout";
import { getDataSource } from "@/shared/db/data-source";
import { checkEnvironment } from "@/shared/env-check";
import { dispatchBatch, queueMetrics } from "@/shared/events";
import { hasBearerToken } from "@/shared/http/bearer";
import { loggerFor } from "@/shared/log";
import { purgeRateLimits } from "@/shared/rate-limit";
import { handlers } from "./handlers";

const log = loggerFor("worker");

// Em produção, o que falta no ambiente aparece logo na partida (o plano
// gratuito do Render não tem shell para rodar o npm run env:check)
if (process.env.NODE_ENV === "production") {
  const { errors, warnings } = checkEnvironment(process.env, "worker");
  for (const problem of errors) log.error({ problem }, "Ambiente do worker");
  for (const problem of warnings) log.warn({ problem }, "Ambiente do worker");
}
const IDLE_MS = Number(process.env.WORKER_IDLE_MS ?? 1_000);
/** Intervalo dos jobs: expiração, comissões, métricas e limpeza. */
const JOBS_EVERY_MS = 60_000;
/** Retenção de dados pessoais (LGPD): uma vez por hora basta. */
const RETENTION_EVERY_MS = 60 * 60_000;
let lastRetention = 0;

// Erros do worker no Sentry, se houver SENTRY_DSN (sem dados pessoais)
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: process.env.SENTRY_ENVIRONMENT ?? "production",
    tracesSampleRate: 0,
  });
}

/**
 * Health check (hospedagem e E2E): GET /health → 200; GET /metrics → saúde
 * da fila em JSON, só com `Authorization: Bearer $METRICS_TOKEN` (sem a
 * variável, 404). Porta de WORKER_HEALTH_PORT ou, como Web Service no
 * Render, a PORT do próprio Render.
 */
function startHealthServer(
  port: number,
  dataSource: Awaited<ReturnType<typeof getDataSource>>,
) {
  const token = process.env.METRICS_TOKEN;
  const server = createServer((request, response) => {
    if (request.url === "/health") return response.writeHead(200).end();
    if (request.url === "/metrics" && token) {
      if (!hasBearerToken(request.headers.authorization, token)) {
        return response.writeHead(401, { "www-authenticate": "Bearer" }).end();
      }
      queueMetrics(dataSource).then(
        (metrics) =>
          response
            .writeHead(200, { "content-type": "application/json" })
            .end(JSON.stringify(metrics)),
        () => response.writeHead(503).end(),
      );
      return;
    }
    response.writeHead(404).end();
  });
  server.listen(port);
  return server;
}

async function runJobs(dataSource: Awaited<ReturnType<typeof getDataSource>>) {
  const expired = await expireOverdueOrders();
  if (expired > 0) log.info({ expired }, "pedidos expirados");
  const released = await releaseDueCommissions();
  if (released > 0) log.info({ released }, "comissões liberadas");
  await purgeRateLimits(dataSource);
  if (Date.now() - lastRetention >= RETENTION_EVERY_MS) {
    lastRetention = Date.now();
    const auth = await purgeExpiredAuthData();
    const carts = await purgeAbandonedCarts();
    if (carts + auth.sessions + auth.verifications + auth.loginFailures > 0) {
      log.info({ carts, ...auth }, "retenção: dados vencidos apagados");
    }
  }
  const metrics = await queueMetrics(dataSource);
  log.info({ queue: metrics }, "métricas da fila");
  if (metrics.deadLetters > 0) {
    log.warn({ deadLetters: metrics.deadLetters }, "eventos na dead letter");
  }
}

async function main() {
  let running = true;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      log.info({ signal }, "encerrando após o lote atual");
      running = false;
    });
  }
  const dataSource = await getDataSource();
  const port = process.env.WORKER_HEALTH_PORT ?? process.env.PORT;
  const health = port ? startHealthServer(Number(port), dataSource) : null;
  log.info({ handlers: handlers.length }, "worker iniciado");
  let nextJobs = 0;
  while (running) {
    try {
      if (Date.now() >= nextJobs) {
        nextJobs = Date.now() + JOBS_EVERY_MS;
        await runJobs(dataSource);
      }
      const result = await dispatchBatch({
        dataSource,
        handlers,
        onError: (event, handler, error) => {
          log.error(
            {
              error,
              handler: handler.name,
              eventType: event.type,
              eventId: event.id,
            },
            "handler falhou",
          );
          Sentry.captureException(error, {
            tags: { handler: handler.name, eventType: event.type },
            extra: { eventId: event.id },
          });
        },
      });
      if (result.claimed > 0) log.info({ batch: result }, "lote processado");
      else await sleep(IDLE_MS);
    } catch (error) {
      log.error({ error }, "erro ao processar lote");
      Sentry.captureException(error);
      await sleep(IDLE_MS * 5);
    }
  }
  health?.close();
  await dataSource.destroy();
  await Sentry.flush(2000);
}

main().catch(async (error: unknown) => {
  log.fatal({ error }, "falha fatal");
  Sentry.captureException(error);
  await Sentry.flush(2000);
  process.exit(1);
});
