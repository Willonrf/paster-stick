import { setTimeout as sleep } from "node:timers/promises";
import * as Sentry from "@sentry/node";
import { purgeAbandonedCarts } from "@/modules/cart";
import { purgeOldTickets } from "@/modules/support";
import { purgeExpiredAuthData } from "@/modules/identity";
import { expireOverdueOrders } from "@/modules/ordering";
import { releaseDueCommissions } from "@/modules/payout";
import { getDataSource } from "@/shared/db/data-source";
import { checkEnvironment } from "@/shared/env-check";
import { dispatchBatch, queueMetrics } from "@/shared/events";
import { createHealthServer } from "@/shared/health";
import { loggerFor } from "@/shared/log";
import { purgeRateLimits } from "@/shared/rate-limit";
import {
  SENTRY_DATA_COLLECTION,
  environmentOf,
  releaseOf,
  scrubEvent,
} from "@/shared/telemetry";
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
/** Batida do /health: cada volta do loop e cada handler concluído. */
let lastBeatAt = Date.now();
const beat = () => {
  lastBeatAt = Date.now();
};

// Erros do worker no Sentry, se houver SENTRY_DSN (sem dados pessoais), com o
// commit do Render como versão
if (process.env.SENTRY_DSN) {
  Sentry.init({
    dsn: process.env.SENTRY_DSN,
    environment: environmentOf(process.env),
    release: releaseOf(process.env),
    dataCollection: SENTRY_DATA_COLLECTION,
    tracesSampleRate: 0,
    beforeSend: (event) => scrubEvent(event),
  });
}

/**
 * Check-in no Sentry a cada ciclo dos jobs: se o worker parar ou hibernar, o
 * Sentry avisa sem depender do uptime (alerta worker-fora).
 */
const JOBS_MONITOR = {
  schedule: { type: "interval", value: 1, unit: "minute" },
  checkinMargin: 5,
  maxRuntime: 5,
  failureIssueThreshold: 2,
  recoveryThreshold: 1,
} as const;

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
    const tickets = await purgeOldTickets();
    if (
      carts +
        tickets +
        auth.sessions +
        auth.verifications +
        auth.loginFailures >
      0
    ) {
      log.info(
        { carts, tickets, ...auth },
        "retenção: dados vencidos apagados",
      );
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
  const health = port
    ? createHealthServer({
        pingDatabase: () => dataSource.query("SELECT 1"),
        lastBeatAt: () => lastBeatAt,
        metricsToken: process.env.METRICS_TOKEN,
        metrics: () => queueMetrics(dataSource),
      }).listen(Number(port))
    : null;
  log.info({ handlers: handlers.length }, "worker iniciado");
  let nextJobs = 0;
  while (running) {
    beat();
    try {
      if (Date.now() >= nextJobs) {
        nextJobs = Date.now() + JOBS_EVERY_MS;
        await Sentry.withMonitor(
          "worker-jobs",
          () => runJobs(dataSource),
          JOBS_MONITOR,
        );
      }
      const result = await dispatchBatch({
        dataSource,
        handlers,
        onProgress: beat,
        // eventId, eventType, aggregateId, handler e attempt vêm do contexto da entrega
        onError: (event, handler, error, attempt) => {
          log.error({ error }, "handler falhou");
          Sentry.captureException(error, {
            tags: { handler: handler.name, eventType: event.type },
            extra: {
              eventId: event.id,
              aggregateId: event.aggregateId,
              attempt,
            },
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
