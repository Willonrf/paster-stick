import { makeRecordAuditLog } from "./application/record-audit-log";
import { typeormAuditLogRepository } from "./infra/audit-log.repository";

export type { AuditEntry } from "./domain/audit-entry";
export { AuditLogSchema } from "./infra/audit-log.schema";

/** Registra uma ação administrativa. Chame dentro da transação da ação. */
export const recordAuditLog = makeRecordAuditLog(typeormAuditLogRepository);
