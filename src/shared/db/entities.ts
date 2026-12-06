import type { EntitySchema } from "typeorm";
import { AuditLogSchema } from "@/modules/audit";
import { catalogSchemas } from "@/modules/catalog";
import { NotificationSchema } from "@/modules/notification";
import {
  OutboxEventSchema,
  ProcessedEventSchema,
} from "../events/outbox.schema";

// Cada módulo exporta os EntitySchemas de infra/ pela API pública e eles são registrados aqui.
// As tabelas do Better Auth (identity) não usam EntitySchema: ver CreateIdentity.
// É uma função (e não uma lista pronta) porque os módulos importam o DataSource:
// lida só ao criar o DataSource, quando todos já carregaram, evita import circular.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const entities = (): EntitySchema<any>[] => [
  OutboxEventSchema,
  ProcessedEventSchema,
  AuditLogSchema,
  NotificationSchema,
  ...catalogSchemas,
];
