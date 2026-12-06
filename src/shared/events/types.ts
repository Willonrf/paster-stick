import type { EntityManager } from "typeorm";

/** Contrato de evento de domínio. Mudar o payload exige nova `version`. */
export interface DomainEvent<TPayload = unknown> {
  id: string;
  type: string;
  version: number;
  occurredAt: Date;
  aggregateId: string;
  payload: TPayload;
}

export type NewEvent<TPayload = unknown> = Pick<
  DomainEvent<TPayload>,
  "type" | "version" | "aggregateId" | "payload"
> &
  Partial<Pick<DomainEvent<TPayload>, "id" | "occurredAt">>;

/**
 * Consumidor de um tipo de evento. `name` precisa ser único e estável:
 * é a chave de idempotência em `processed_events`.
 * `handle` roda numa transação própria; grave os efeitos no banco usando `manager`.
 */
export interface EventHandler<TPayload = unknown> {
  name: string;
  eventType: string;
  handle(event: DomainEvent<TPayload>, manager: EntityManager): Promise<void>;
}

/** Porta de publicação: troque por um broker (RabbitMQ, SQS, Kafka) sem mexer no domínio. */
export interface EventBus {
  /** Grava os eventos na mesma transação do agregado (`manager`). */
  publish(manager: EntityManager, events: NewEvent[]): Promise<void>;
}
