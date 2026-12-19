import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatOrderNumber } from "@/modules/ordering";
import {
  STATUS_LABELS,
  SUBJECT_LABELS,
  formatProtocol,
  getTicketForStaff,
  parseProtocol,
  responseDeadline,
} from "@/modules/support";
import { ActionForm } from "../../../_components/action-form";
import { TicketThread } from "../../../_components/ticket-thread";
import { UrgencyBadge } from "../../../_components/urgency-badge";
import { guardArea } from "../../../_lib/guard";
import {
  assumeTicketAction,
  closeTicketAction,
  staffNoteAction,
  staffReplyAction,
} from "../../../_lib/support-actions";

export const metadata: Metadata = { title: "Chamado | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Chamado na tela da equipe: conversa, notas internas e ações. */
export default async function StaffTicketPage({
  params,
}: PageProps<"/adm/atendimento/[protocolo]">) {
  const { protocolo } = await params;
  const user = await guardArea("adm", `/adm/atendimento/${protocolo}`);
  const number = parseProtocol(protocolo);
  const ticket = number ? await getTicketForStaff(user, number) : null;
  if (!ticket) notFound();
  const protocol = formatProtocol(ticket.number);
  const closed = ticket.status === "ENCERRADO";

  return (
    <div className="stack">
      <p>
        <Link href="/adm/atendimento">← Atendimento</Link>
      </p>
      <h1>Chamado {protocol}</h1>
      <dl className="ticket-meta">
        <div>
          <dt>Assunto</dt>
          <dd>{SUBJECT_LABELS[ticket.subject]}</dd>
        </div>
        <div>
          <dt>Cliente</dt>
          <dd>
            {ticket.name} · {ticket.email}
            {!ticket.customerId && " (sem conta)"}
          </dd>
        </div>
        <div>
          <dt>Pedido</dt>
          <dd>
            {ticket.orderId && ticket.orderNumber ? (
              <Link href={`/adm/pedidos/${ticket.orderId}`}>
                {formatOrderNumber(ticket.orderNumber)}
              </Link>
            ) : (
              "—"
            )}
          </dd>
        </div>
        <div>
          <dt>Situação</dt>
          <dd>
            {STATUS_LABELS[ticket.status]}{" "}
            <UrgencyBadge urgency={ticket.urgency} />
          </dd>
        </div>
        {ticket.awaitingSince && (
          <div>
            <dt>Responder até</dt>
            <dd>{dateTime.format(responseDeadline(ticket.awaitingSince))}</dd>
          </div>
        )}
      </dl>

      <section aria-labelledby="conversa" className="stack">
        <h2 id="conversa" className="h3">
          Conversa
        </h2>
        <TicketThread messages={ticket.messages} customerLabel={ticket.name} />
      </section>

      {!closed && (
        <>
          <section aria-labelledby="responder" className="card stack">
            <h2 id="responder" className="h3">
              Responder ao cliente
            </h2>
            <p className="muted">
              Vai por e-mail para {ticket.email}, com o protocolo {protocol}.
            </p>
            <ActionForm
              action={staffReplyAction}
              submitLabel="Enviar resposta"
              variant="primary"
            >
              <input type="hidden" name="protocol" value={protocol} />
              <div className="field">
                <label htmlFor="staff-reply">Resposta</label>
                <textarea
                  id="staff-reply"
                  name="message"
                  required
                  minLength={10}
                  maxLength={5000}
                  rows={6}
                />
              </div>
            </ActionForm>
          </section>
          <section aria-labelledby="nota" className="card stack">
            <h2 id="nota" className="h3">
              Nota interna
            </h2>
            <p className="muted">Só a equipe vê. Não muda o prazo.</p>
            <ActionForm
              action={staffNoteAction}
              submitLabel="Salvar nota"
              variant="outline"
            >
              <input type="hidden" name="protocol" value={protocol} />
              <div className="field">
                <label htmlFor="staff-note">Nota</label>
                <textarea
                  id="staff-note"
                  name="message"
                  required
                  minLength={10}
                  maxLength={5000}
                  rows={3}
                />
              </div>
            </ActionForm>
          </section>
          <div className="actions">
            {ticket.status === "ABERTO" && (
              <ActionForm
                action={assumeTicketAction}
                submitLabel="Assumir o chamado"
                variant="outline"
              >
                <input type="hidden" name="protocol" value={protocol} />
              </ActionForm>
            )}
            <ActionForm
              action={closeTicketAction}
              submitLabel="Encerrar o chamado"
              variant="outline"
            >
              <input type="hidden" name="protocol" value={protocol} />
            </ActionForm>
          </div>
        </>
      )}
    </div>
  );
}
