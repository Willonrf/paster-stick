import type { CurrentUser } from "@/modules/identity";
import { getUserNames } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { deadLetters } from "@/shared/events";
import { makeAuditAdmin } from "./application/admin";
import { makeRecordAuditLog } from "./application/record-audit-log";
import type { AuditFilters } from "./domain/audit-filters";
import { typeormAuditLogRepository } from "./infra/audit-log.repository";

export type { AuditEntry } from "./domain/audit-entry";
export type { AuditLog } from "./application/ports";
export { AuditError } from "./domain/errors";
export {
  AUDIT_CONTEXTS,
  AUDIT_PAGE_SIZE,
  actionLabel,
  auditSearchParams,
  parseAuditFilters,
  type AuditFilters,
} from "./domain/audit-filters";
export { AuditLogSchema } from "./infra/audit-log.schema";

/** Registra uma ação administrativa. Chame dentro da transação da ação. */
export const recordAuditLog = makeRecordAuditLog(typeormAuditLogRepository);

const admin = makeAuditAdmin({
  repository: typeormAuditLogRepository,
  deadLetters,
  // Embrulhada: identity e audit se importam (papéis são auditados)
  userNames: (ids) => getUserNames(ids),
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** /adm/auditoria: ações da equipe, mais recentes primeiro. Só ADMIN. */
export const listAuditLogs = (actor: CurrentUser, filters: AuditFilters) =>
  admin.logs(actor, filters);

/** /adm/fila: eventos na dead letter (pendentes ou resolvidos). Só ADMIN. */
export const listDeadLetters = (
  actor: CurrentUser,
  status: "pendentes" | "resolvidos",
) => admin.deadLetters(actor, status);

/** Devolve o evento à fila, com as tentativas zeradas. Auditado. */
export const retryDeadLetter = (actor: CurrentUser, eventId: string) =>
  admin.retry(actor, eventId);

/** Encerra o evento sem reprocessar, com o que foi feito. Auditado. */
export const discardDeadLetter = (
  actor: CurrentUser,
  eventId: string,
  reason: string,
) => admin.discard(actor, eventId, reason);
