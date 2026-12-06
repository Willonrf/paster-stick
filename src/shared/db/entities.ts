import type { EntitySchema } from "typeorm";
import { AuditLogSchema } from "@/modules/audit";
import { NotificationSchema } from "@/modules/notification";
import {
  OutboxEventSchema,
  ProcessedEventSchema,
} from "../events/outbox.schema";

// Cada módulo exporta os EntitySchemas de infra/ pela API pública e eles são registrados aqui.
// As tabelas do Better Auth (identity) não usam EntitySchema: ver CreateIdentity.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const entities: EntitySchema<any>[] = [
  OutboxEventSchema,
  ProcessedEventSchema,
  AuditLogSchema,
  NotificationSchema,
];
