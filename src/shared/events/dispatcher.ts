import type { DataSource } from "typeorm";
import { withLogContext } from "../log";
import { retryDelayMs } from "./backoff";
import {
  OutboxEventSchema,
  ProcessedEventSchema,
  type OutboxEventRow,
} from "./outbox.schema";
import type { DomainEvent, EventHandler } from "./types";

export interface DispatchOptions {
  dataSource: DataSource;
  handlers: readonly EventHandler[];
  batchSize?: number;
  /** Tempo que um evento fica reservado para este worker antes de voltar à fila. */
  leaseMs?: number;
  /** Após esse número de falhas o evento vai para a dead letter. */
  maxAttempts?: number;
  now?: () => Date;
  /** Chamado no contexto de log da entrega; `attempt` é a tentativa que falhou (1, 2…). */
  onError?: (
    event: DomainEvent,
    handler: EventHandler,
    error: unknown,
    attempt: number,
  ) => void;
  /** Chamado a cada handler concluído (com sucesso ou não): batida do /health do worker. */
  onProgress?: () => void;
}

export interface DispatchResult {
  claimed: number;
  processed: number;
  failed: number;
  deadLettered: number;
}

export function assertUniqueHandlerNames(handlers: readonly EventHandler[]) {
  const seen = new Set<string>();
  for (const { name } of handlers) {
    if (seen.has(name)) throw new Error(`Handler duplicado: ${name}`);
    seen.add(name);
  }
}

/**
 * Correlação pela fila: toda linha de log de uma entrega (do handler e dos
 * módulos que ele chama) sai com o evento, o agregado e o handler.
 */
export const deliveryLogContext = (
  event: DomainEvent,
  handler: EventHandler,
  attempt: number,
) => ({
  eventId: event.id,
  eventType: event.type,
  aggregateId: event.aggregateId,
  handler: handler.name,
  attempt,
});

/**
 * Reserva um lote de eventos pendentes (FOR UPDATE SKIP LOCKED, sem duplicar entre
 * workers), entrega a cada handler inscrito e registra sucesso, retry ou dead letter.
 * Entrega at-least-once; a idempotência vem de `processed_events`.
 */
export async function dispatchBatch({
  dataSource,
  handlers,
  batchSize = 20,
  leaseMs = 60_000,
  maxAttempts = 10,
  now = () => new Date(),
  onError,
  onProgress,
}: DispatchOptions): Promise<DispatchResult> {
  assertUniqueHandlerNames(handlers);
  const result: DispatchResult = {
    claimed: 0,
    processed: 0,
    failed: 0,
    deadLettered: 0,
  };

  const claimedAt = now();
  const rows = await dataSource.transaction(async (manager) => {
    const pending = await manager
      .createQueryBuilder(OutboxEventSchema, "e")
      .where("e.processedAt IS NULL")
      .andWhere("e.deadLetteredAt IS NULL")
      .andWhere("e.availableAt <= :now", { now: claimedAt })
      .orderBy("e.occurredAt", "ASC")
      .addOrderBy("e.id", "ASC")
      .limit(batchSize)
      .setLock("pessimistic_write")
      .setOnLocked("skip_locked")
      .getMany();
    if (pending.length > 0) {
      await manager.update(
        OutboxEventSchema,
        pending.map((e) => e.id),
        { availableAt: new Date(claimedAt.getTime() + leaseMs) },
      );
    }
    return pending;
  });
  result.claimed = rows.length;

  for (const row of rows) {
    const event = toDomainEvent(row);
    const errors: string[] = [];

    const attempt = row.attempts + 1;
    for (const handler of handlers.filter((h) => h.eventType === event.type)) {
      await withLogContext(
        deliveryLogContext(event, handler, attempt),
        async () => {
          try {
            await dataSource.transaction(async (manager) => {
              const done = await manager.exists(ProcessedEventSchema, {
                where: { eventId: event.id, handler: handler.name },
              });
              if (done) return;
              await handler.handle(event, manager);
              await manager.insert(ProcessedEventSchema, {
                eventId: event.id,
                handler: handler.name,
              });
            });
          } catch (error) {
            onError?.(event, handler, error, attempt);
            errors.push(`${handler.name}: ${describe(error)}`);
          }
        },
      );
      onProgress?.();
    }

    if (errors.length === 0) {
      await dataSource.manager.update(OutboxEventSchema, row.id, {
        processedAt: now(),
        lastError: null,
      });
      result.processed += 1;
      continue;
    }

    const failedAt = now();
    const dead = attempt >= maxAttempts;
    await dataSource.manager.update(OutboxEventSchema, row.id, {
      attempts: attempt,
      lastError: errors.join("\n").slice(0, 4_000),
      availableAt: new Date(failedAt.getTime() + retryDelayMs(attempt)),
      deadLetteredAt: dead ? failedAt : null,
    });
    if (dead) result.deadLettered += 1;
    else result.failed += 1;
  }

  return result;
}

function toDomainEvent(row: OutboxEventRow): DomainEvent {
  return {
    id: row.id,
    type: row.type,
    version: row.version,
    occurredAt: row.occurredAt,
    aggregateId: row.aggregateId,
    payload: row.payload,
  };
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
