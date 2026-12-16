import type { DataSource } from "typeorm";
import type { FieldCipher } from "./crypto";

/** Coluna cifrada de uma tabela: o módulo dono descreve a própria. */
export interface EncryptedColumn {
  table: string;
  column: string;
  /** Dado associado da linha (o mesmo usado ao cifrar). */
  context: (id: string) => string;
}

export interface ReencryptReport {
  table: string;
  column: string;
  /** Linhas com valor cifrado. */
  total: number;
  /** Já estavam na chave atual. */
  current: number;
  /** Recifradas (ou que seriam, no modo de simulação). */
  rotated: number;
  /** Ids que nenhuma chave decifra: investigar antes de tirar a chave antiga. */
  failed: string[];
}

const IDENTIFIER = /^[a-z_]+$/;
const BATCH = 500;

/**
 * Recifra com a chave atual os valores que ainda estão numa chave anterior
 * (`DATA_ENCRYPTION_KEY_PREVIOUS`). Idempotente: o que já está na chave atual
 * fica como está, então pode ser rodada de novo depois de uma falha. Cada
 * linha é gravada só se o valor não mudou desde a leitura. Sem `dryRun: false`
 * apenas conta. Nunca registra o valor decifrado.
 */
export async function reencryptColumn(
  dataSource: DataSource,
  cipher: FieldCipher,
  target: EncryptedColumn,
  options: { dryRun: boolean },
): Promise<ReencryptReport> {
  if (!IDENTIFIER.test(target.table) || !IDENTIFIER.test(target.column)) {
    throw new Error(`Nome inválido: ${target.table}.${target.column}`);
  }
  const report: ReencryptReport = {
    table: target.table,
    column: target.column,
    total: 0,
    current: 0,
    rotated: 0,
    failed: [],
  };
  let lastId = "00000000-0000-0000-0000-000000000000";
  for (;;) {
    const rows: { id: string; value: string }[] = await dataSource.query(
      `SELECT id::text AS id, "${target.column}" AS value FROM "${target.table}"
        WHERE "${target.column}" IS NOT NULL AND id > $1
        ORDER BY id LIMIT ${BATCH}`,
      [lastId],
    );
    if (rows.length === 0) break;
    lastId = rows[rows.length - 1].id;
    for (const row of rows) {
      report.total++;
      const context = target.context(row.id);
      let plain: string;
      try {
        if (cipher.isCurrent(row.value, context)) {
          report.current++;
          continue;
        }
        plain = cipher.decrypt(row.value, context);
      } catch {
        report.failed.push(row.id);
        continue;
      }
      report.rotated++;
      if (options.dryRun) continue;
      await dataSource.query(
        `UPDATE "${target.table}" SET "${target.column}" = $1
          WHERE id = $2 AND "${target.column}" = $3`,
        [cipher.encrypt(plain, context), row.id, row.value],
      );
    }
  }
  return report;
}
