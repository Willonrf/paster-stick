import type { EventHandler } from "@/shared/events";
import type { Mailer } from "@/shared/mail";
import { ticketAnsweredEmail, ticketOpenedEmail } from "../domain/templates";
import type { NotificationLog } from "./ports";

/** Payloads v1 (contratos em support/events.ts). */
interface AtendimentoAbertoV1 {
  ticketId: string;
  number: number;
  customerId: string | null;
  email: string;
  subject: string;
  subjectLabel: string;
}
interface AtendimentoRespondidoV1 {
  ticketId: string;
  number: number;
  customerId: string | null;
  name: string;
  email: string;
  message: string;
}

interface Deps {
  mailer: Mailer;
  log: NotificationLog;
  siteUrl: string;
}

/** Protocolo como o cliente vê (support: `formatProtocol`). */
const protocolOf = (number: number) => `#A${number}`;

function assertV1(event: { type: string; version: number }) {
  if (event.version !== 1) {
    throw new Error(`${event.type} v${event.version} não suportado`);
  }
}

/** Quem abriu sem conta não tem página do chamado: só o e-mail. */
const ticketUrl = (
  deps: Deps,
  p: { customerId: string | null; number: number },
) =>
  p.customerId
    ? `${deps.siteUrl.replace(/\/$/, "")}/conta/atendimento/A${p.number}`
    : null;

/** Visitante: o registro do envio fica no chamado, não no e-mail. */
const recipientKey = (p: { customerId: string | null; ticketId: string }) =>
  p.customerId ?? `chamado:${p.ticketId}`;

/** Protocolo por e-mail a quem abriu o chamado. */
export function makeTicketOpenedEmailHandler(
  deps: Deps,
): EventHandler<AtendimentoAbertoV1> {
  return {
    name: "notification.atendimento_aberto",
    eventType: "atendimento.aberto",
    async handle(event, manager) {
      assertV1(event);
      const p = event.payload;
      const isNew = await deps.log.register(manager, {
        userId: recipientKey(p),
        eventId: event.id,
        channel: "email",
        template: "atendimento_aberto",
      });
      if (!isNew) return;
      await deps.mailer.send({
        to: p.email,
        ...ticketOpenedEmail({
          protocol: protocolOf(p.number),
          subject: p.subjectLabel,
          ticketUrl: ticketUrl(deps, p),
        }),
      });
    },
  };
}

/** A resposta da equipe vai por e-mail, com o protocolo. */
export function makeTicketAnsweredEmailHandler(
  deps: Deps,
): EventHandler<AtendimentoRespondidoV1> {
  return {
    name: "notification.atendimento_respondido",
    eventType: "atendimento.respondido",
    async handle(event, manager) {
      assertV1(event);
      const p = event.payload;
      const isNew = await deps.log.register(manager, {
        userId: recipientKey(p),
        eventId: event.id,
        channel: "email",
        template: "atendimento_respondido",
      });
      if (!isNew) return;
      await deps.mailer.send({
        to: p.email,
        ...ticketAnsweredEmail({
          name: p.name,
          protocol: protocolOf(p.number),
          message: p.message,
          ticketUrl: ticketUrl(deps, p),
        }),
      });
    },
  };
}
