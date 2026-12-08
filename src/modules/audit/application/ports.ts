import type { EntityManager } from "typeorm";
import type { DeadLetter } from "@/shared/events";
import type { AuditEntry } from "../domain/audit-entry";
import type { AuditFilters } from "../domain/audit-filters";

/** Linha gravada, com o momento da ação. */
export interface AuditLog extends AuditEntry {
  id: string;
  at: Date;
}

export interface AuditLogRepository {
  insert(manager: EntityManager, entry: AuditEntry): Promise<void>;
  /** Mais recentes primeiro; traz uma linha a mais para saber se há próxima página. */
  list(
    manager: EntityManager,
    filters: AuditFilters,
    limit: number,
  ): Promise<AuditLog[]>;
}

/** Dead letter da fila (src/shared/events). */
export interface DeadLetterStore {
  list(
    manager: EntityManager,
    status: "pendentes" | "resolvidos",
    limit: number,
  ): Promise<DeadLetter[]>;
  countPending(manager: EntityManager): Promise<number>;
  requeue(
    manager: EntityManager,
    id: string,
    at: Date,
  ): Promise<DeadLetter | null>;
  resolve(
    manager: EntityManager,
    id: string,
    at: Date,
  ): Promise<DeadLetter | null>;
}

/** Nomes dos autores (API pública do identity). */
export type UserNames = (
  ids: string[],
) => Promise<Map<string, { name: string; email: string }>>;
