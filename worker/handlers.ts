import { cartHandlers } from "@/modules/cart";
import { catalogHandlers } from "@/modules/catalog";
import { curationHandlers } from "@/modules/curation";
import { funnelHandlers } from "@/modules/funnel";
import { notificationHandlers } from "@/modules/notification";
import { orderingHandlers } from "@/modules/ordering";
import { paymentHandlers } from "@/modules/payment";
import { payoutHandlers } from "@/modules/payout";
import { pricingHandlers } from "@/modules/pricing";
import { productionHandlers } from "@/modules/production";
import { supportHandlers } from "@/modules/support";
import type { EventHandler } from "@/shared/events";
import { mailerFromEnv } from "@/shared/mail";

// Handlers de todos os módulos, importados das APIs públicas (src/modules/*/index.ts).
export const handlers: EventHandler[] = [
  ...notificationHandlers({
    mailer: mailerFromEnv(),
    siteUrl: process.env.BETTER_AUTH_URL,
  }),
  ...cartHandlers(),
  ...catalogHandlers(),
  ...curationHandlers(),
  ...orderingHandlers(),
  ...paymentHandlers(),
  ...pricingHandlers(),
  ...productionHandlers(),
  ...payoutHandlers(),
  ...supportHandlers(),
  ...funnelHandlers(),
];
