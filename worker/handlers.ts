import { notificationHandlers } from "@/modules/notification";
import type { EventHandler } from "@/shared/events";
import { mailerFromEnv } from "@/shared/mail";

// Handlers de todos os módulos, importados das APIs públicas (src/modules/*/index.ts).
export const handlers: EventHandler[] = [
  ...notificationHandlers({ mailer: mailerFromEnv() }),
];
