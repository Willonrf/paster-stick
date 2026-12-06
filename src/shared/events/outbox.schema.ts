import { EntitySchema } from "typeorm";

export interface OutboxEventRow {
  id: string;
  type: string;
  version: number;
  aggregateId: string;
  payload: object;
  occurredAt: Date;
  availableAt: Date;
  attempts: number;
  lastError: string | null;
  processedAt: Date | null;
  deadLetteredAt: Date | null;
}

export const OutboxEventSchema = new EntitySchema<OutboxEventRow>({
  name: "OutboxEvent",
  tableName: "outbox_events",
  columns: {
    id: { type: "uuid", primary: true },
    type: { type: "text" },
    version: { type: "integer" },
    aggregateId: { type: "text", name: "aggregate_id" },
    payload: { type: "jsonb" },
    occurredAt: { type: "timestamptz", name: "occurred_at" },
    availableAt: { type: "timestamptz", name: "available_at" },
    attempts: { type: "integer", default: 0 },
    lastError: { type: "text", name: "last_error", nullable: true },
    processedAt: { type: "timestamptz", name: "processed_at", nullable: true },
    deadLetteredAt: {
      type: "timestamptz",
      name: "dead_lettered_at",
      nullable: true,
    },
  },
  indices: [
    {
      name: "IDX_outbox_events_pending",
      columns: ["availableAt"],
      where: `"processed_at" IS NULL AND "dead_lettered_at" IS NULL`,
    },
  ],
});

export interface ProcessedEventRow {
  eventId: string;
  handler: string;
  processedAt: Date;
}

export const ProcessedEventSchema = new EntitySchema<ProcessedEventRow>({
  name: "ProcessedEvent",
  tableName: "processed_events",
  columns: {
    eventId: { type: "uuid", primary: true, name: "event_id" },
    handler: { type: "text", primary: true },
    processedAt: {
      type: "timestamptz",
      name: "processed_at",
      createDate: true,
    },
  },
});
