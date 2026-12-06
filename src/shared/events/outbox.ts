import { randomUUID } from "node:crypto";
import type { EntityManager } from "typeorm";
import { OutboxEventSchema } from "./outbox.schema";
import type { EventBus, NewEvent } from "./types";

/** EventBus do monolito: Transactional Outbox no PostgreSQL. */
export const outboxEventBus: EventBus = {
  async publish(manager: EntityManager, events: NewEvent[]) {
    if (events.length === 0) return;
    if (!manager.queryRunner?.isTransactionActive) {
      throw new Error(
        "Publique eventos dentro da transação que altera o agregado",
      );
    }
    const now = new Date();
    await manager.insert(
      OutboxEventSchema,
      events.map((event) => ({
        id: event.id ?? randomUUID(),
        type: event.type,
        version: event.version,
        aggregateId: event.aggregateId,
        payload: event.payload as object,
        occurredAt: event.occurredAt ?? now,
        availableAt: now,
        attempts: 0,
      })),
    );
  },
};
