import type { EventHandler } from "@/shared/events";
import type { Mailer } from "@/shared/mail";
import { welcomeEmail } from "../domain/templates";
import type { NotificationLog } from "./ports";

/** Payload do evento `usuario.cadastrado` v1 (publicado pelo módulo identity). */
interface UsuarioCadastradoV1 {
  userId: string;
  email: string;
  name: string;
}

export function makeWelcomeEmailHandler(deps: {
  mailer: Mailer;
  log: NotificationLog;
}): EventHandler<UsuarioCadastradoV1> {
  return {
    name: "notification.boas_vindas",
    eventType: "usuario.cadastrado",
    async handle(event, manager) {
      if (event.version !== 1) {
        throw new Error(`usuario.cadastrado v${event.version} não suportado`);
      }
      const { userId, email, name } = event.payload;
      const isNew = await deps.log.register(manager, {
        userId,
        eventId: event.id,
        channel: "email",
        template: "boas_vindas",
      });
      if (!isNew) return;
      await deps.mailer.send({ to: email, ...welcomeEmail({ name }) });
    },
  };
}
