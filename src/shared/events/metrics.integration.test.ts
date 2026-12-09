import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { openTestDatabase } from "../../../tests/support/database";
import { queueMetrics } from "./metrics";

let db: DataSource;
beforeAll(async () => {
  db = await openTestDatabase();
});
afterAll(() => db.destroy());

const insert = (sql: string) =>
  db.query(
    `INSERT INTO outbox_events (id, type, version, aggregate_id, payload, occurred_at, available_at, attempts, processed_at, dead_lettered_at)
     VALUES (gen_random_uuid(), 'teste', 1, 'x', '{}'::jsonb, ${sql})`,
  );

describe("queueMetrics", () => {
  it("fila vazia", async () => {
    expect(await queueMetrics(db)).toEqual({
      ready: 0,
      retrying: 0,
      deadLetters: 0,
      oldestPendingSeconds: 0,
      processedLastHour: 0,
    });
  });

  it("conta prontos, em retry, dead letter e processados", async () => {
    await insert(`now() - interval '90 seconds', now(), 0, NULL, NULL`);
    await insert(`now(), now() + interval '1 minute', 2, NULL, NULL`);
    await insert(`now(), now(), 10, NULL, now()`);
    await insert(`now(), now(), 1, now(), NULL`);
    await insert(
      `now() - interval '2 hours', now(), 1, now() - interval '2 hours', NULL`,
    );
    const metrics = await queueMetrics(db);
    expect(metrics).toMatchObject({
      ready: 1,
      retrying: 1,
      deadLetters: 1,
      processedLastHour: 1,
    });
    expect(metrics.oldestPendingSeconds).toBeGreaterThanOrEqual(89);
  });
});
