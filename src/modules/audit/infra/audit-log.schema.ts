import { EntitySchema } from "typeorm";

export interface AuditLogRow {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: object | null;
  after: object | null;
  ip: string | null;
  at: Date;
}

export const AuditLogSchema = new EntitySchema<AuditLogRow>({
  name: "AuditLog",
  tableName: "audit_logs",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    actorId: { type: "text", name: "actor_id", nullable: true },
    action: { type: "text" },
    entityType: { type: "text", name: "entity_type" },
    entityId: { type: "text", name: "entity_id" },
    before: { type: "jsonb", nullable: true },
    after: { type: "jsonb", nullable: true },
    ip: { type: "text", nullable: true },
    at: { type: "timestamptz", createDate: true },
  },
  indices: [
    { name: "IDX_audit_logs_entity", columns: ["entityType", "entityId"] },
    { name: "IDX_audit_logs_actor", columns: ["actorId"] },
  ],
});
