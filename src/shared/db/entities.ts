import type { EntitySchema } from "typeorm";
import {
  OutboxEventSchema,
  ProcessedEventSchema,
} from "../events/outbox.schema";

// Cada módulo exporta os EntitySchemas de infra/ e eles são registrados aqui.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const entities: EntitySchema<any>[] = [
  OutboxEventSchema,
  ProcessedEventSchema,
];
