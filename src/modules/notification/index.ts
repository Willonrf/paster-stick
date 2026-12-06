import type { EventHandler } from "@/shared/events";
import type { Mailer } from "@/shared/mail";
import { makeWelcomeEmailHandler } from "./application/welcome-email.handler";
import { typeormNotificationLog } from "./infra/notification-log";

export { magicLinkEmail, welcomeEmail } from "./domain/templates";
export { NotificationSchema } from "./infra/notification.schema";

/** Handlers de eventos do módulo, registrados no worker. */
export function notificationHandlers({
  mailer,
}: {
  mailer: Mailer;
}): EventHandler[] {
  return [
    makeWelcomeEmailHandler({
      mailer,
      log: typeormNotificationLog,
    }) as EventHandler,
  ];
}
