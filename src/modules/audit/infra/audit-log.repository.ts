import type { AuditLogRepository } from "../application/ports";
import { AuditLogSchema } from "./audit-log.schema";

export const typeormAuditLogRepository: AuditLogRepository = {
  async insert(manager, entry) {
    await manager.insert(AuditLogSchema, {
      actorId: entry.actorId,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: entry.before ?? null,
      after: entry.after ?? null,
      ip: entry.ip ?? null,
    });
  },
};
