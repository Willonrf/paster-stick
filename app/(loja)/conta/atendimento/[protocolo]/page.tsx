import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatOrderNumber } from "@/modules/ordering";
import {
  STATUS_LABELS,
  SUBJECT_LABELS,
  formatProtocol,
  getMyTicket,
  parseProtocol,
} from "@/modules/support";
import { ActionForm } from "../../../../_components/action-form";
import { TicketThread } from "../../../../_components/ticket-thread";
import { guardArea } from "../../../../_lib/guard";
import { replyMyTicketAction } from "../../../../_lib/support-actions";

export const metadata: Metadata = { title: "Chamado | Paster Stick" };

/** Chamado do cliente: a conversa e a resposta. De outra pessoa = 404. */
export default async function MyTicketPage({
  params,
}: PageProps<"/conta/atendimento/[protocolo]">) {
  const { protocolo } = await params;
  const user = await guardArea("conta", `/conta/atendimento/${protocolo}`);
  const number = parseProtocol(protocolo);
  const ticket = number ? await getMyTicket(user, number) : null;
  if (!ticket) notFound();
  const protocol = formatProtocol(ticket.number);
  return (
    <div className="stack narrow">
      <p>
        <Link href="/conta/atendimento">← Meus chamados</Link>
      </p>
      <h1>Chamado {protocol}</h1>
      <p>
        {SUBJECT_LABELS[ticket.subject]} · {STATUS_LABELS[ticket.status]}
        {ticket.orderId && ticket.orderNumber && (
          <>
            {" "}
            · Pedido{" "}
            <Link href={`/conta/pedidos/${ticket.orderId}`}>
              {formatOrderNumber(ticket.orderNumber)}
            </Link>
          </>
        )}
      </p>
      <TicketThread messages={ticket.messages} customerLabel="Você" />
      {ticket.status === "ENCERRADO" ? (
        <p className="muted">
          Este chamado foi encerrado.{" "}
          <Link href="/ajuda/contato">Abrir um novo chamado</Link>
        </p>
      ) : (
        <ActionForm
          action={replyMyTicketAction}
          submitLabel="Enviar mensagem"
          variant="outline"
        >
          <input type="hidden" name="protocol" value={protocol} />
          <div className="field">
            <label htmlFor="ticket-reply">Nova mensagem</label>
            <textarea
              id="ticket-reply"
              name="message"
              required
              minLength={10}
              maxLength={5000}
              rows={4}
            />
          </div>
        </ActionForm>
      )}
    </div>
  );
}
