import { createServer, type Server } from "node:http";
import { hasBearerToken } from "./http/bearer";

/**
 * Saúde do worker (OB1 do plano de observabilidade). O `GET /health` é
 * profundo: 503 se o banco não responde em 2 s ou se o worker não dá sinal
 * de vida (volta do loop ou handler concluído) há mais de 2 min. O corpo
 * fica vazio: nada de detalhe para quem não é da equipe.
 *
 * O Render usa o mesmo caminho (healthCheckPath): 15 s de falha tiram a
 * instância do tráfego e 60 s a reiniciam. Um worker travado se recupera
 * sozinho; um handler só, preso por mais de 3 min, é reiniciado e volta pelo
 * retry (a lease do outbox é de 1 min).
 */
export const DB_TIMEOUT_MS = 2_000;
export const MAX_SILENCE_MS = 2 * 60_000;

export interface HealthInput {
  databaseOk: boolean;
  lastBeatAt: number;
  now: number;
}

export const isHealthy = ({ databaseOk, lastBeatAt, now }: HealthInput) =>
  databaseOk && now - lastBeatAt <= MAX_SILENCE_MS;

/** Resolve `true` se a promessa termina sem erro dentro do prazo. */
export async function completesWithin(
  work: () => Promise<unknown>,
  ms: number,
): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), ms);
  });
  try {
    return await Promise.race([work().then(() => true), timeout]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export interface HealthServerOptions {
  /** Consulta mínima ao banco (ex.: `SELECT 1`). */
  pingDatabase: () => Promise<unknown>;
  /** Última batida do worker (ms desde a época). */
  lastBeatAt: () => number;
  /** Token do `/metrics`; sem ele, o `/metrics` responde 404. */
  metricsToken?: string;
  metrics: () => Promise<unknown>;
  now?: () => number;
  databaseTimeoutMs?: number;
}

/**
 * `GET /health` → 200 ou 503; `GET /metrics` → saúde da fila em JSON, só com
 * `Authorization: Bearer $METRICS_TOKEN`.
 */
export function createHealthServer({
  pingDatabase,
  lastBeatAt,
  metricsToken,
  metrics,
  now = Date.now,
  databaseTimeoutMs = DB_TIMEOUT_MS,
}: HealthServerOptions): Server {
  return createServer((request, response) => {
    if (request.url === "/health") {
      void completesWithin(pingDatabase, databaseTimeoutMs).then(
        (databaseOk) => {
          const healthy = isHealthy({
            databaseOk,
            lastBeatAt: lastBeatAt(),
            now: now(),
          });
          response.writeHead(healthy ? 200 : 503).end();
        },
      );
      return;
    }
    if (request.url === "/metrics" && metricsToken) {
      if (!hasBearerToken(request.headers.authorization, metricsToken)) {
        return response.writeHead(401, { "www-authenticate": "Bearer" }).end();
      }
      metrics().then(
        (body) =>
          response
            .writeHead(200, { "content-type": "application/json" })
            .end(JSON.stringify(body)),
        () => response.writeHead(503).end(),
      );
      return;
    }
    response.writeHead(404).end();
  });
}
