import { inject } from "vitest";
import type { DataSource } from "typeorm";
import { createDataSource } from "@/shared/db/data-source";

/**
 * Abre um DataSource para o Postgres do Testcontainers num schema exclusivo do
 * arquivo de teste, com as migrações aplicadas. Arquivos rodam em paralelo sem
 * enxergar os dados uns dos outros.
 */
export async function openTestDatabase(): Promise<DataSource> {
  const schema = `test_${crypto.randomUUID().replaceAll("-", "")}`;
  const admin = await createDataSource(inject("databaseUrl")).initialize();
  await admin.query(`CREATE SCHEMA "${schema}"`);
  await admin.destroy();

  const url = new URL(inject("databaseUrl"));
  url.searchParams.set("options", `-c search_path=${schema}`);
  const dataSource = await createDataSource(url.toString()).initialize();
  await dataSource.runMigrations();
  return dataSource;
}

/** URL de conexão do DataSource de teste (inclui o search_path do schema exclusivo). */
export const databaseUrlOf = (dataSource: DataSource) =>
  (dataSource.options as { url: string }).url;
