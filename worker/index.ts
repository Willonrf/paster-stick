import { createServer } from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { expireOverdueOrders } from "@/modules/ordering";
import { releaseDueCommissions } from "@/modules/payout";
import { getDataSource } from "@/shared/db/data-source";
import { dispatchBatch } from "@/shared/events";
import { handlers } from "./handlers";

const IDLE_MS = Number(process.env.WORKER_IDLE_MS ?? 1_000);
/** Intervalo dos jobs: expiração de pedidos e liberação de comissões. */
const EXPIRATION_EVERY_MS = 60_000;

/**
 * Health check (hospedagem e E2E): GET /health → 200. Porta de
 * WORKER_HEALTH_PORT ou, como Web Service no Render, a PORT do próprio Render.
 */
function startHealthServer(port: number) {
  const server = createServer((request, response) => {
    response.writeHead(request.url === "/health" ? 200 : 404).end();
  });
  server.listen(port);
  return server;
}

async function main() {
  let running = true;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      console.info(`[worker] ${signal} recebido, encerrando após o lote atual`);
      running = false;
    });
  }
  const dataSource = await getDataSource();
  const port = process.env.WORKER_HEALTH_PORT ?? process.env.PORT;
  const health = port ? startHealthServer(Number(port)) : null;
  console.info(`[worker] iniciado com ${handlers.length} handler(s)`);
  let nextExpiration = 0;
  while (running) {
    try {
      if (Date.now() >= nextExpiration) {
        nextExpiration = Date.now() + EXPIRATION_EVERY_MS;
        const expired = await expireOverdueOrders();
        if (expired > 0)
          console.info(`[worker] ${expired} pedido(s) expirado(s)`);
        const released = await releaseDueCommissions();
        if (released > 0)
          console.info(`[worker] comissões liberadas em ${released} pedido(s)`);
      }
      const result = await dispatchBatch({
        dataSource,
        handlers,
        onError: (event, handler, error) =>
          console.error(
            `[worker] ${handler.name} falhou em ${event.type} (${event.id})`,
            error,
          ),
      });
      if (result.claimed > 0) console.info("[worker] lote", result);
      else await sleep(IDLE_MS);
    } catch (error) {
      console.error("[worker] erro ao processar lote", error);
      await sleep(IDLE_MS * 5);
    }
  }
  health?.close();
  await dataSource.destroy();
}

main().catch((error: unknown) => {
  console.error("[worker] falha fatal", error);
  process.exit(1);
});
