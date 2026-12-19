import type { Metadata } from "next";
import Link from "next/link";
import {
  STATUS_LABELS,
  SUBJECT_LABELS,
  formatProtocol,
  listMyTickets,
} from "@/modules/support";
import { guardArea } from "../../../_lib/guard";

export const metadata: Metadata = { title: "Meus chamados | Paster Stick" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Chamados do cliente na central de atendimento (L1). */
export default async function MyTicketsPage() {
  const user = await guardArea("conta", "/conta/atendimento");
  const tickets = await listMyTickets(user);
  return (
    <div className="stack">
      <p>
        <Link href="/conta">← Minha conta</Link>
      </p>
      <h1>Meus chamados</h1>
      <p>
        <Link href="/ajuda/contato">Abrir um chamado</Link>
      </p>
      {tickets.length === 0 ? (
        <p>Você ainda não abriu chamados.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">Chamados</caption>
            <thead>
              <tr>
                <th scope="col">Protocolo</th>
                <th scope="col">Assunto</th>
                <th scope="col">Aberto em</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/conta/atendimento/A${t.number}`}>
                      {formatProtocol(t.number)}
                    </Link>
                  </td>
                  <td>{SUBJECT_LABELS[t.subject]}</td>
                  <td>{dateFormat.format(t.createdAt)}</td>
                  <td>{STATUS_LABELS[t.status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
