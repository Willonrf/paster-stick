import type { EntitySchema } from "typeorm";
import { AuditLogSchema } from "@/modules/audit";
import { cartSchemas } from "@/modules/cart";
import { catalogSchemas } from "@/modules/catalog";
import { creatorSchemas } from "@/modules/creator";
import { curationSchemas } from "@/modules/curation";
import { funnelSchemas } from "@/modules/funnel";
import { NotificationSchema } from "@/modules/notification";
import { orderingSchemas } from "@/modules/ordering";
import { paymentSchemas } from "@/modules/payment";
import { payoutSchemas } from "@/modules/payout";
import { pricingSchemas } from "@/modules/pricing";
import { productionSchemas } from "@/modules/production";
import { shippingSchemas } from "@/modules/shipping";
import { supportSchemas } from "@/modules/support";
import {
  OutboxEventSchema,
  ProcessedEventSchema,
} from "../events/outbox.schema";
import { RateLimitCounterSchema } from "../rate-limit/rate-limit.schema";

// Cada módulo exporta os EntitySchemas de infra/ pela API pública e eles são registrados aqui.
// As tabelas do Better Auth (identity) não usam EntitySchema: ver CreateIdentity.
// É uma função (e não uma lista pronta) porque os módulos importam o DataSource:
// lida só ao criar o DataSource, quando todos já carregaram, evita import circular.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const entities = (): EntitySchema<any>[] => [
  OutboxEventSchema,
  ProcessedEventSchema,
  RateLimitCounterSchema,
  AuditLogSchema,
  NotificationSchema,
  ...catalogSchemas,
  ...pricingSchemas,
  ...shippingSchemas,
  ...cartSchemas,
  ...orderingSchemas,
  ...paymentSchemas,
  ...productionSchemas,
  ...creatorSchemas,
  ...curationSchemas,
  ...payoutSchemas,
  ...supportSchemas,
  ...funnelSchemas,
];
