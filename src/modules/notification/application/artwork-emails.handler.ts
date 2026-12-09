import type { EventHandler } from "@/shared/events";
import type { Mailer } from "@/shared/mail";
import { artworkStatusEmail, artworkSubmittedEmail } from "../domain/templates";
import type { NotificationLog } from "./ports";

/** Payload de `arte.status_alterado` v1 (módulo curation). */
interface ArteStatusAlteradoV1 {
  artworkId: string;
  artistId: string;
  email: string;
  name: string;
  title: string;
  from: string | null;
  to: string;
  comment: string | null;
}

/** Payload de `arte.enviada` v1 (módulo curation). */
interface ArteEnviadaV1 {
  artworkId: string;
  artistId: string;
  artistName: string;
  title: string;
  submission: number;
}

interface Deps {
  mailer: Mailer;
  log: NotificationLog;
  siteUrl: string;
  /** Quem cuida da curadoria (contas ADMIN, do identity). */
  curators: () => Promise<{ id: string; email: string }[]>;
}

const base = (siteUrl: string) => siteUrl.replace(/\/$/, "");

function assertV1(event: { type: string; version: number }) {
  if (event.version !== 1) {
    throw new Error(`${event.type} v${event.version} não suportado`);
  }
}

/** O artista recebe um e-mail a cada mudança de status, com o comentário. */
export function makeArtworkStatusEmailHandler(
  deps: Deps,
): EventHandler<ArteStatusAlteradoV1> {
  return {
    name: "notification.arte_status",
    eventType: "arte.status_alterado",
    async handle(event, manager) {
      assertV1(event);
      const p = event.payload;
      const email = artworkStatusEmail({
        ...p,
        artworkUrl: `${base(deps.siteUrl)}/creatorzone/artes/${p.artworkId}`,
      });
      if (!email) return;
      const isNew = await deps.log.register(manager, {
        userId: p.artistId,
        eventId: event.id,
        channel: "email",
        template: `arte_${p.to.toLowerCase()}`,
      });
      if (isNew) await deps.mailer.send({ to: p.email, ...email });
    },
  };
}

/** A equipe da curadoria é avisada de cada envio e reenvio. */
export function makeArtworkSubmittedEmailHandler(
  deps: Deps,
): EventHandler<ArteEnviadaV1> {
  return {
    name: "notification.arte_enviada",
    eventType: "arte.enviada",
    async handle(event, manager) {
      assertV1(event);
      const p = event.payload;
      const email = artworkSubmittedEmail({
        ...p,
        reviewUrl: `${base(deps.siteUrl)}/adm/curadoria`,
      });
      // Um registro por pessoa: reentrega do evento não repete o e-mail
      for (const curator of await deps.curators()) {
        const isNew = await deps.log.register(manager, {
          userId: curator.id,
          eventId: event.id,
          channel: "email",
          template: "arte_enviada_equipe",
        });
        if (isNew) await deps.mailer.send({ to: curator.email, ...email });
      }
    },
  };
}
