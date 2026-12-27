import { describe, expect, it, vi } from "vitest";
import { SLOW_QUERY_MS, queryLogger } from "./query-logger";

const fakeLog = () => ({ info: vi.fn(), warn: vi.fn() });

describe("queryLogger", () => {
  it("avisa a consulta lenta sem os parâmetros, cortando a consulta longa", () => {
    const log = fakeLog();
    const logger = queryLogger(log as never);
    logger.logQuerySlow(612.4, "SELECT * FROM users WHERE email = $1", [
      "a@b.com",
    ]);
    logger.logQuerySlow(900, "SELECT ".padEnd(5_000, "x"));
    expect(log.warn).toHaveBeenNthCalledWith(
      1,
      { ms: 612, query: "SELECT * FROM users WHERE email = $1" },
      "consulta lenta",
    );
    expect(log.warn.mock.calls[1][0].query).toHaveLength(2_000);
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain("a@b.com");
    expect(SLOW_QUERY_MS).toBe(500);
  });

  it("registra migração e aviso do TypeORM; ignora consulta comum e erro", () => {
    const log = fakeLog();
    const logger = queryLogger(log as never);
    logger.logQuery("SELECT 1");
    logger.logQueryError(new Error("x"), "SELECT 1");
    logger.logSchemaBuild("x");
    logger.log("info", "só informação");
    logger.logMigration("AddX aplicada");
    logger.log("warn", "aviso");
    expect(log.info).toHaveBeenCalledExactlyOnceWith(
      { migration: "AddX aplicada" },
      "migração",
    );
    expect(log.warn).toHaveBeenCalledExactlyOnceWith(
      { detail: "aviso" },
      "typeorm",
    );
  });
});
