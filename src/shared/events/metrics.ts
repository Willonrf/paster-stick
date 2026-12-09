import type { DataSource, EntityManager } from "typeorm";

/** Saúde da fila: o worker loga a cada minuto e expõe em GET /metrics. */
export interface QueueMetrics {
  /** Prontos para entrega agora. */
  ready: number;
  /** Falharam e esperam o backoff. */
  retrying: number;
  /** Na dead letter, aguardando a equipe. */
  deadLetters: number;
  /** Idade (s) do evento pendente mais antigo; 0 se a fila está vazia. */
  oldestPendingSeconds: number;
  /** Processados na última hora. */
  processedLastHour: number;
}

export async function queueMetrics(
  db: DataSource | EntityManager,
): Promise<QueueMetrics> {
  const [row] = await db.query(
    `SELECT
       count(*) FILTER (WHERE processed_at IS NULL AND dead_lettered_at IS NULL AND available_at <= now())::int AS ready,
       count(*) FILTER (WHERE processed_at IS NULL AND dead_lettered_at IS NULL AND available_at > now())::int AS retrying,
       count(*) FILTER (WHERE processed_at IS NULL AND dead_lettered_at IS NOT NULL)::int AS dead_letters,
       coalesce(extract(epoch FROM now() - min(occurred_at) FILTER (WHERE processed_at IS NULL AND dead_lettered_at IS NULL)), 0)::int AS oldest,
       count(*) FILTER (WHERE processed_at > now() - interval '1 hour')::int AS processed
     FROM outbox_events`,
  );
  return {
    ready: row.ready,
    retrying: row.retrying,
    deadLetters: row.dead_letters,
    oldestPendingSeconds: row.oldest,
    processedLastHour: row.processed,
  };
}
