import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openTestDatabase } from "../../../tests/support/database";
import { hitRateLimit, purgeRateLimits, rateLimitEnabled } from ".";

let db: DataSource;
beforeAll(async () => {
  db = await openTestDatabase();
});
afterAll(() => db.destroy());

describe("rate limit por janela fixa", () => {
  it("bloqueia acima do limite e reabre quando a janela vence", async () => {
    const rule = { limit: 3, windowSeconds: 60 };
    for (let i = 0; i < 3; i++) {
      expect(await hitRateLimit(db, "cupom:1.2.3.4", rule)).toEqual({
        allowed: true,
      });
    }
    const blocked = await hitRateLimit(db, "cupom:1.2.3.4", rule);
    expect(blocked).toMatchObject({ allowed: false });
    expect(blocked.allowed ? 0 : blocked.retryAfterSeconds).toBeGreaterThan(50);
    // Outra chave não é afetada
    expect(await hitRateLimit(db, "cupom:5.6.7.8", rule)).toEqual({
      allowed: true,
    });

    await db.query(
      `UPDATE rate_limit_counters SET window_started_at = now() - interval '61 seconds' WHERE key = 'cupom:1.2.3.4'`,
    );
    expect(await hitRateLimit(db, "cupom:1.2.3.4", rule)).toEqual({
      allowed: true,
    });
  });

  it("tentativas simultâneas não passam do limite", async () => {
    const rule = { limit: 5, windowSeconds: 60 };
    const results = await Promise.all(
      Array.from({ length: 20 }, () => hitRateLimit(db, "frete:9.9.9.9", rule)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(5);
  });

  it("o worker apaga janelas antigas", async () => {
    await db.query(
      `UPDATE rate_limit_counters SET window_started_at = now() - interval '2 days' WHERE key = 'cupom:5.6.7.8'`,
    );
    await purgeRateLimits(db);
    const keys = await db.query(`SELECT key FROM rate_limit_counters`);
    expect(keys.map((k: { key: string }) => k.key)).not.toContain(
      "cupom:5.6.7.8",
    );
  });

  it("liga em produção e desliga com AUTH_RATE_LIMIT=off", () => {
    expect(rateLimitEnabled({ NODE_ENV: "production" })).toBe(true);
    expect(rateLimitEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(
      rateLimitEnabled({ NODE_ENV: "production", AUTH_RATE_LIMIT: "off" }),
    ).toBe(false);
    expect(rateLimitEnabled({ NODE_ENV: "test", AUTH_RATE_LIMIT: "on" })).toBe(
      true,
    );
  });
});
