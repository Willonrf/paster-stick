import { afterAll, afterEach, describe, expect, inject, it } from "vitest";
import { createDataSource, getDataSource } from "./data-source";

const url = inject("databaseUrl");

describe("createDataSource", () => {
  it("exige DATABASE_URL", () => {
    expect(() => createDataSource("")).toThrow("DATABASE_URL não definida");
  });

  it("conecta ao PostgreSQL e roda as migrações registradas", async () => {
    const dataSource = await createDataSource(url).initialize();
    try {
      await dataSource.runMigrations();
      const [{ ok }] = await dataSource.query("SELECT 1 AS ok");
      expect(ok).toBe(1);
      expect(await dataSource.showMigrations()).toBe(false);
    } finally {
      await dataSource.destroy();
    }
  });
});

describe("getDataSource", () => {
  const original = process.env.DATABASE_URL;

  afterEach(() => {
    process.env.DATABASE_URL = original;
  });

  afterAll(async () => {
    const dataSource = await getDataSource().catch(() => undefined);
    await dataSource?.destroy();
  });

  it("descarta a tentativa que falhou para permitir nova conexão", async () => {
    delete process.env.DATABASE_URL;
    await expect(getDataSource()).rejects.toThrow("DATABASE_URL não definida");

    process.env.DATABASE_URL = url;
    const first = await getDataSource();
    expect(first.isInitialized).toBe(true);
    expect(await getDataSource()).toBe(first);
  });
});
