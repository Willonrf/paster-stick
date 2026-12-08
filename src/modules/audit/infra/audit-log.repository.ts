import type { AuditLog, AuditLogRepository } from "../application/ports";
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

  async list(manager, filters, limit) {
    const query = manager
      .createQueryBuilder(AuditLogSchema, "a")
      .orderBy("a.at", "DESC")
      .addOrderBy("a.id", "DESC")
      .offset((filters.page - 1) * (limit - 1))
      .limit(limit);
    if (filters.context) {
      query.andWhere("a.action LIKE :prefix", {
        prefix: `${filters.context}.%`,
      });
    }
    if (filters.search) {
      // Id exato da entidade (pedido, produto…) ou trecho da ação
      query.andWhere("(a.entityId = :search OR a.action ILIKE :like)", {
        search: filters.search,
        like: `%${filters.search.replace(/[\\%_]/g, "\\$&").replaceAll(" ", "_")}%`,
      });
    }
    const rows = await query.getMany();
    return rows.map((r): AuditLog => ({
      id: r.id,
      actorId: r.actorId,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      before: (r.before as Record<string, unknown> | null) ?? null,
      after: (r.after as Record<string, unknown> | null) ?? null,
      ip: r.ip,
      at: r.at,
    }));
  },
};
