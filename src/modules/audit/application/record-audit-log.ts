import type { EntityManager } from "typeorm";
import { assertAuditEntry, type AuditEntry } from "../domain/audit-entry";
import type { AuditLogRepository } from "./ports";

/** Grava a auditoria na transação da própria ação (`manager`), para nunca divergirem. */
export function makeRecordAuditLog(repository: AuditLogRepository) {
  return async (manager: EntityManager, entry: AuditEntry) => {
    if (!manager.queryRunner?.isTransactionActive) {
      throw new Error("Grave a auditoria dentro da transação da ação");
    }
    await repository.insert(manager, assertAuditEntry(entry));
  };
}
