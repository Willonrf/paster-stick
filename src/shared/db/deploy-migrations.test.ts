import type { DataSource } from "typeorm";
import { describe, expect, it, vi } from "vitest";
import { deployMigrationPlan, runDeployMigrations } from "./deploy-migrations";

describe("migrações no deploy", () => {
  it("roda quando MIGRATION_DATABASE_URL existe, em qualquer ambiente", () => {
    for (const VERCEL_ENV of ["production", "preview", undefined]) {
      expect(
        deployMigrationPlan({
          MIGRATION_DATABASE_URL: " postgres://db ",
          VERCEL_ENV,
        }),
      ).toEqual({ run: true, url: "postgres://db" });
    }
  });

  it("pula fora de produção e falha em produção sem a variável", () => {
    expect(deployMigrationPlan({ VERCEL_ENV: "preview" })).toMatchObject({
      run: false,
    });
    expect(deployMigrationPlan({})).toMatchObject({
      run: false,
    });
    expect(() => deployMigrationPlan({ VERCEL_ENV: "production" })).toThrow(
      "MIGRATION_DATABASE_URL",
    );
  });

  it("aplica numa transação só e fecha a conexão mesmo com erro", async () => {
    const fake = (runMigrations: DataSource["runMigrations"]) => {
      const destroy = vi.fn(async () => {});
      const dataSource = { runMigrations, destroy } as unknown as DataSource;
      const create = vi.fn(() => ({
        initialize: async () => dataSource,
      })) as unknown as (url: string) => DataSource;
      return { create, destroy };
    };

    const ok = fake(vi.fn(async () => [{ name: "CreateCart1" }]) as never);
    await expect(
      runDeployMigrations("postgres://db", ok.create),
    ).resolves.toEqual(["CreateCart1"]);
    expect(ok.create).toHaveBeenCalledWith("postgres://db");
    expect(ok.destroy).toHaveBeenCalledOnce();

    const failing = fake(
      vi.fn(async () => {
        throw new Error("falhou");
      }) as never,
    );
    await expect(
      runDeployMigrations("postgres://db", failing.create),
    ).rejects.toThrow("falhou");
    expect(failing.destroy).toHaveBeenCalledOnce();
  });
});
