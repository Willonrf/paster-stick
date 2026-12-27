import type { Logger as TypeOrmLogger } from "typeorm";
import { loggerFor } from "../log";

/** Consulta acima disso vira aviso no log (`maxQueryExecutionTime`). */
export const SLOW_QUERY_MS = 500;
/** Tamanho máximo da consulta no log (as geradas pelo TypeORM são longas). */
const QUERY_MAX = 2_000;

/**
 * Logger do TypeORM que escreve no pino (`module: "db"`): só consultas lentas,
 * migrações e avisos do próprio TypeORM. A consulta sai sem os parâmetros
 * (podem ter e-mail, documento ou token); o contexto de correlação da
 * requisição ou da fila vem junto.
 */
export function queryLogger(log = loggerFor("db")): TypeOrmLogger {
  const noop = () => {};
  return {
    logQuery: noop,
    logQueryError: noop,
    logSchemaBuild: noop,
    logQuerySlow(time, query) {
      log.warn(
        { ms: Math.round(time), query: query.slice(0, QUERY_MAX) },
        "consulta lenta",
      );
    },
    logMigration(message) {
      log.info({ migration: message }, "migração");
    },
    log(level, message) {
      if (level === "warn") log.warn({ detail: String(message) }, "typeorm");
    },
  };
}
