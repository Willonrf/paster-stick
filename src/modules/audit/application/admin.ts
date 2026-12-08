import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import { AuditError } from "../domain/errors";
import { AUDIT_PAGE_SIZE, type AuditFilters } from "../domain/audit-filters";
import type { AuditEntry } from "../domain/audit-entry";
import type { AuditLogRepository, DeadLetterStore, UserNames } from "./ports";

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
const DEAD_LETTER_LIMIT = 100;

/**
 * /adm/auditoria e /adm/fila: só ADMIN (com 2FA). A auditoria é somente
 * leitura; reprocessar ou descartar um evento da dead letter também é auditado.
 */
export function makeAuditAdmin(deps: {
  repository: AuditLogRepository;
  deadLetters: DeadLetterStore;
  userNames: UserNames;
  recordAuditLog: (manager: EntityManager, entry: AuditEntry) => Promise<void>;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const { repository, deadLetters, read, write } = deps;
  const clock = deps.now ?? (() => new Date());

  /** Autor legível: nome e e-mail, "Sistema" sem autor, id se a conta sumiu. */
  async function withActors<T extends { actorId: string | null }>(rows: T[]) {
    const names = await deps.userNames(
      rows.flatMap((r) => (r.actorId ? [r.actorId] : [])),
    );
    return rows.map((row) => ({
      ...row,
      actor: row.actorId ? (names.get(row.actorId) ?? null) : null,
    }));
  }

  return {
    async logs(actor: CurrentUser, filters: AuditFilters) {
      authorize(actor, ["ADMIN"]);
      const rows = await repository.list(
        await read(),
        filters,
        AUDIT_PAGE_SIZE + 1,
      );
      return {
        logs: await withActors(rows.slice(0, AUDIT_PAGE_SIZE)),
        hasNext: rows.length > AUDIT_PAGE_SIZE,
      };
    },

    async deadLetters(actor: CurrentUser, status: "pendentes" | "resolvidos") {
      authorize(actor, ["ADMIN"]);
      const manager = await read();
      const [events, pending] = await Promise.all([
        deadLetters.list(manager, status, DEAD_LETTER_LIMIT),
        deadLetters.countPending(manager),
      ]);
      return { events, pending };
    },

    /** Volta para a fila (depois de corrigida a causa). */
    async retry(actor: CurrentUser, eventId: string) {
      authorize(actor, ["ADMIN"]);
      if (!isUuid(eventId)) throw new AuditError("Evento não encontrado.");
      return write(async (manager) => {
        const event = await deadLetters.requeue(manager, eventId, clock());
        if (!event) {
          throw new AuditError(
            "Este evento não está mais na dead letter. Recarregue a página.",
          );
        }
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "fila.evento_reprocessado",
          entityType: "outbox_event",
          entityId: event.id,
          before: { attempts: event.attempts, lastError: event.lastError },
          after: { type: event.type, aggregateId: event.aggregateId },
        });
        return event;
      });
    },

    /** Encerra sem reprocessar, com motivo (ex.: reembolso feito à mão). */
    async discard(actor: CurrentUser, eventId: string, reason: string) {
      authorize(actor, ["ADMIN"]);
      const why = reason.trim();
      if (why.length < 3 || why.length > 300) {
        throw new AuditError("Explique o que foi feito (3 a 300 caracteres).");
      }
      if (!isUuid(eventId)) throw new AuditError("Evento não encontrado.");
      return write(async (manager) => {
        const event = await deadLetters.resolve(manager, eventId, clock());
        if (!event) {
          throw new AuditError(
            "Este evento não está mais na dead letter. Recarregue a página.",
          );
        }
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "fila.evento_descartado",
          entityType: "outbox_event",
          entityId: event.id,
          before: { attempts: event.attempts, lastError: event.lastError },
          after: {
            type: event.type,
            aggregateId: event.aggregateId,
            reason: why,
          },
        });
        return event;
      });
    },
  };
}
