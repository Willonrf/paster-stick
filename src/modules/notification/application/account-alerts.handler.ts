import type { EventHandler } from "@/shared/events";
import type { Mailer } from "@/shared/mail";
import {
  emailChangedEmail,
  passwordChangedEmail,
  payoutDetailsChangedEmail,
  twoFactorDisabledEmail,
  type EmailContent,
} from "../domain/templates";
import type { NotificationLog } from "./ports";

/** Payloads v1 (contratos em identity/events.ts e creator/events.ts). */
interface UsuarioSenhaAlteradaV1 {
  userId: string;
  name: string;
  email: string;
}
interface UsuarioEmailAlteradoV1 {
  userId: string;
  name: string;
  oldEmail: string;
  newEmail: string;
}
interface Usuario2faDesligadoV1 {
  userId: string;
  name: string;
  email: string;
}
interface ArtistaDadosRepasseAlteradosV1 {
  artistId: string;
  userId: string;
  name: string;
  email: string;
  pixKeyType: string;
  pixKey: string;
}

interface Deps {
  mailer: Mailer;
  log: NotificationLog;
  siteUrl: string;
}

/** Um aviso de mudança na conta: um e-mail por evento, mesmo reentregue. */
function alert<P extends { userId: string }>(
  deps: Deps,
  spec: {
    name: string;
    eventType: string;
    template: string;
    to: (payload: P) => string;
    content: (payload: P, siteUrl: string) => EmailContent;
  },
): EventHandler<P> {
  const siteUrl = deps.siteUrl.replace(/\/$/, "");
  return {
    name: spec.name,
    eventType: spec.eventType,
    async handle(event, manager) {
      if (event.version !== 1) {
        throw new Error(`${event.type} v${event.version} não suportado`);
      }
      const isNew = await deps.log.register(manager, {
        userId: event.payload.userId,
        eventId: event.id,
        channel: "email",
        template: spec.template,
      });
      if (!isNew) return;
      await deps.mailer.send({
        to: spec.to(event.payload),
        ...spec.content(event.payload, siteUrl),
      });
    },
  };
}

/**
 * AS3: o dono da conta fica sabendo de cada mudança sensível (senha, e-mail,
 * 2FA e dados de repasse), para agir se não foi ele. A troca de e-mail avisa
 * o endereço antigo.
 */
export function makeAccountAlertHandlers(deps: Deps): EventHandler[] {
  return [
    alert<UsuarioSenhaAlteradaV1>(deps, {
      name: "notification.senha_alterada",
      eventType: "usuario.senha_alterada",
      template: "senha_alterada",
      to: (p) => p.email,
      content: (p, siteUrl) => passwordChangedEmail({ name: p.name, siteUrl }),
    }),
    alert<UsuarioEmailAlteradoV1>(deps, {
      name: "notification.email_alterado",
      eventType: "usuario.email_alterado",
      template: "email_alterado",
      to: (p) => p.oldEmail,
      content: (p, siteUrl) =>
        emailChangedEmail({ name: p.name, newEmail: p.newEmail, siteUrl }),
    }),
    alert<Usuario2faDesligadoV1>(deps, {
      name: "notification.2fa_desligado",
      eventType: "usuario.2fa_desligado",
      template: "2fa_desligado",
      to: (p) => p.email,
      content: (p, siteUrl) =>
        twoFactorDisabledEmail({ name: p.name, siteUrl }),
    }),
    alert<ArtistaDadosRepasseAlteradosV1>(deps, {
      name: "notification.dados_repasse_alterados",
      eventType: "artista.dados_repasse_alterados",
      template: "dados_repasse_alterados",
      to: (p) => p.email,
      content: (p, siteUrl) =>
        payoutDetailsChangedEmail({ name: p.name, pixKey: p.pixKey, siteUrl }),
    }),
  ] as EventHandler[];
}
