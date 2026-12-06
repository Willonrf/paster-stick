import { getDataSource } from "@/shared/db/data-source";
import { dispatchBatch } from "@/shared/events";
import { setTimeout as sleep } from "node:timers/promises";
import { handlers } from "./handlers";

const IDLE_MS = Number(process.env.WORKER_IDLE_MS ?? 1_000);

async function main() {
  let running = true;
  for (const signal of ["SIGINT", "SIGTERM"] as const) {
    process.on(signal, () => {
      console.info(`[worker] ${signal} recebido, encerrando após o lote atual`);
      running = false;
    });
  }

  const dataSource = await getDataSource();
  console.info(`[worker] iniciado com ${handlers.length} handler(s)`);

  while (running) {
    try {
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

  await dataSource.destroy();
}

main().catch((error: unknown) => {
  console.error("[worker] falha fatal", error);
  process.exit(1);
});
