import { listUsersWithRole } from "@/modules/identity";
import { rejectionMessage } from "@/modules/payment";
import type { EventHandler } from "@/shared/events";
import { loggerFor } from "@/shared/log";
import type { Mailer } from "@/shared/mail";
import {
  makeOrderShippedEmailHandler,
  makeOrderStatusEmailHandler,
  makePaymentRejectedEmailHandler,
} from "./application/order-emails.handler";
import {
  makeArtworkStatusEmailHandler,
  makeArtworkSubmittedEmailHandler,
} from "./application/artwork-emails.handler";
import { makeAccountAlertHandlers } from "./application/account-alerts.handler";
import {
  makeTicketAnsweredEmailHandler,
  makeTicketOpenedEmailHandler,
} from "./application/support-emails.handler";
import { makeWelcomeEmailHandler } from "./application/welcome-email.handler";
import { typeormNotificationLog } from "./infra/notification-log";

export {
  magicLinkEmail,
  resetPasswordEmail,
  verifyEmailEmail,
  confirmEmailChangeEmail,
  welcomeEmail,
} from "./domain/templates";
export { NotificationSchema } from "./infra/notification.schema";

const log = loggerFor("notification");

/**
 * Uma linha por e-mail entregue ao transporte, sem destinatário nem assunto:
 * o handler (que identifica o modelo) e o `eventId` vêm do contexto da fila.
 */
export const loggedMailer = (mailer: Mailer): Mailer => ({
  async send(message) {
    await mailer.send(message);
    log.info("e-mail enviado");
  },
});

/** Handlers de eventos do módulo, registrados no worker. */
export function notificationHandlers({
  mailer,
  siteUrl = "http://localhost:3000",
}: {
  mailer: Mailer;
  /** Endereço público do site (links dos e-mails). */
  siteUrl?: string;
}): EventHandler[] {
  const deps = {
    mailer: loggedMailer(mailer),
    log: typeormNotificationLog,
    siteUrl,
    rejectionMessage: (detail: string | null) => rejectionMessage(detail),
    curators: () => listUsersWithRole("ADMIN"),
  };
  return [
    makeWelcomeEmailHandler(deps) as EventHandler,
    makeOrderStatusEmailHandler(deps) as EventHandler,
    makeOrderShippedEmailHandler(deps) as EventHandler,
    makePaymentRejectedEmailHandler(deps) as EventHandler,
    makeArtworkStatusEmailHandler(deps) as EventHandler,
    makeArtworkSubmittedEmailHandler(deps) as EventHandler,
    ...makeAccountAlertHandlers(deps),
    makeTicketOpenedEmailHandler(deps) as EventHandler,
    makeTicketAnsweredEmailHandler(deps) as EventHandler,
  ];
}
