import { DataSource } from "typeorm";
import { entities } from "./entities";
import { migrations } from "./migrations";
import { SLOW_QUERY_MS, queryLogger } from "./query-logger";

export function createDataSource(url = process.env.DATABASE_URL): DataSource {
  if (!url) throw new Error("DATABASE_URL não definida");
  return new DataSource({
    type: "postgres",
    // gen_random_uuid() já vem no PostgreSQL 13+ (sem extensão uuid-ossp)
    uuidExtension: "pgcrypto",
    url,
    entities: entities(),
    migrations,
    // Toda mudança de schema passa por migração revisada
    synchronize: false,
    migrationsRun: false,
    // Consulta lenta vira aviso no pino (sem os parâmetros)
    maxQueryExecutionTime: SLOW_QUERY_MS,
    logger: queryLogger(),
  });
}

const globalForDb = globalThis as unknown as {
  dataSource?: Promise<DataSource>;
};

/** DataSource único do processo, reaproveitado entre recargas do Next.js em desenvolvimento. */
export function getDataSource(): Promise<DataSource> {
  globalForDb.dataSource ??= Promise.resolve()
    .then(() => createDataSource().initialize())
    .catch((error: unknown) => {
      globalForDb.dataSource = undefined;
      throw error;
    });
  return globalForDb.dataSource;
}
