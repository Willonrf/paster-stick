import type { DataSource } from "typeorm";
import { getDataSource } from "../db/data-source";

export { RateLimitCounterSchema } from "./rate-limit.schema";

export interface RateLimitRule {
  limit: number;
  windowSeconds: number;
}

/**
 * Limites da aplicação (login e cadastro ficam no Better Auth). Por IP:
 * cupom contra força bruta de códigos, frete e CEP porque cada consulta vai
 * a uma API paga, webhooks antes de conferir a assinatura; exportação de
 * dados por conta (consulta pesada).
 */
export const RATE_LIMITS = {
  cupom: { limit: 10, windowSeconds: 600 },
  frete: { limit: 40, windowSeconds: 600 },
  webhook: { limit: 300, windowSeconds: 60 },
  exportacao: { limit: 5, windowSeconds: 3600 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

export type RateLimitResult =
  { allowed: true } | { allowed: false; retryAfterSeconds: number };

/**
 * Ligado em produção; `AUTH_RATE_LIMIT=off` desliga este e o do Better Auth
 * (E2E contra o build de produção, tudo do mesmo IP).
 */
export const rateLimitEnabled = (env: NodeJS.ProcessEnv = process.env) =>
  env.AUTH_RATE_LIMIT === undefined
    ? env.NODE_ENV === "production"
    : env.AUTH_RATE_LIMIT !== "off";

/** Conta uma tentativa na janela fixa da chave (upsert atômico no Postgres). */
export async function hitRateLimit(
  dataSource: DataSource,
  key: string,
  rule: RateLimitRule,
): Promise<RateLimitResult> {
  const [row]: { hits: number; window_started_at: Date }[] =
    await dataSource.query(
      `INSERT INTO rate_limit_counters (key, window_started_at, hits)
       VALUES ($1, now(), 1)
       ON CONFLICT (key) DO UPDATE SET
         hits = CASE WHEN rate_limit_counters.window_started_at <= now() - make_interval(secs => $2)
                     THEN 1 ELSE rate_limit_counters.hits + 1 END,
         window_started_at = CASE WHEN rate_limit_counters.window_started_at <= now() - make_interval(secs => $2)
                     THEN now() ELSE rate_limit_counters.window_started_at END
       RETURNING hits, window_started_at`,
      [key.slice(0, 200), rule.windowSeconds],
    );
  if (row.hits <= rule.limit) return { allowed: true };
  const endsAt = row.window_started_at.getTime() + rule.windowSeconds * 1000;
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((endsAt - Date.now()) / 1000)),
  };
}

/** Limite `name` para o sujeito (IP ou conta); desligado fora de produção. */
export async function rateLimit(
  name: RateLimitName,
  subject: string,
): Promise<RateLimitResult> {
  if (!rateLimitEnabled()) return { allowed: true };
  return hitRateLimit(
    await getDataSource(),
    `${name}:${subject}`,
    RATE_LIMITS[name],
  );
}

/** Job do worker: apaga janelas encerradas há mais de um dia. */
export async function purgeRateLimits(dataSource: DataSource) {
  await dataSource.query(
    `DELETE FROM rate_limit_counters WHERE window_started_at < now() - interval '1 day'`,
  );
}
