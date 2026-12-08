import type { EntityManager } from "typeorm";
import { OutboxEventSchema, type OutboxEventRow } from "./outbox.schema";

/** Evento que esgotou as tentativas, como a equipe o vê no /adm. */
export type DeadLetter = Pick<
  OutboxEventRow,
  | "id"
  | "type"
  | "version"
  | "aggregateId"
  | "payload"
  | "occurredAt"
  | "attempts"
  | "lastError"
  | "deadLetteredAt"
  | "processedAt"
>;

/**
 * Dead letter da fila. Pendentes: aguardam decisão. Resolvidos: descartados
 * pela equipe (ganham `processed_at`, o erro fica para consulta).
 */
export const deadLetters = {
  async list(
    manager: EntityManager,
    status: "pendentes" | "resolvidos",
    limit: number,
  ): Promise<DeadLetter[]> {
    return manager
      .createQueryBuilder(OutboxEventSchema, "e")
      .where("e.deadLetteredAt IS NOT NULL")
      .andWhere(
        status === "pendentes"
          ? "e.processedAt IS NULL"
          : "e.processedAt IS NOT NULL",
      )
      .orderBy("e.deadLetteredAt", "DESC")
      .addOrderBy("e.id", "ASC")
      .limit(limit)
      .getMany();
  },

  async countPending(manager: EntityManager): Promise<number> {
    return manager
      .createQueryBuilder(OutboxEventSchema, "e")
      .where("e.deadLetteredAt IS NOT NULL AND e.processedAt IS NULL")
      .getCount();
  },

  /**
   * Volta para a fila com as tentativas zeradas. Os handlers que já tinham
   * processado o evento não rodam de novo (`processed_events`). Devolve o
   * evento, ou null se ele não estava mais pendente na dead letter.
   */
  async requeue(
    manager: EntityManager,
    id: string,
    at: Date,
  ): Promise<DeadLetter | null> {
    return conditional(manager, id, {
      deadLetteredAt: null,
      attempts: 0,
      availableAt: at,
    });
  },

  /** Encerra sem reprocessar (a equipe resolveu fora do sistema). */
  async resolve(
    manager: EntityManager,
    id: string,
    at: Date,
  ): Promise<DeadLetter | null> {
    return conditional(manager, id, { processedAt: at });
  },
};

async function conditional(
  manager: EntityManager,
  id: string,
  set: Partial<OutboxEventRow>,
) {
  const event = await manager
    .createQueryBuilder(OutboxEventSchema, "e")
    .where("e.id = :id", { id })
    .andWhere("e.deadLetteredAt IS NOT NULL AND e.processedAt IS NULL")
    .setLock("pessimistic_write")
    .getOne();
  if (!event) return null;
  await manager.update(OutboxEventSchema, id, set);
  return event;
}
