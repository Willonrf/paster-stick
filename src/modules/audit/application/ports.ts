import type { EntityManager } from "typeorm";
import type { AuditEntry } from "../domain/audit-entry";

export interface AuditLogRepository {
  insert(manager: EntityManager, entry: AuditEntry): Promise<void>;
}
