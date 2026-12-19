import type { Metadata } from "next";
import Link from "next/link";
import { formatOrderNumber } from "@/modules/ordering";
import {
  ALERT_DAYS,
  RESPONSE_DAYS,
  STATUS_LABELS,
  SUBJECT_LABELS,
  formatProtocol,
  listSupportQueue,
  responseDeadline,
  type QueueFilter,
} from "@/modules/support";
import { UrgencyBadge } from "../../_components/urgency-badge";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = { title: "Atendimento | Paster Stick" };

const FILTERS: { value: QueueFilter; label: string }[] = [
  { value: "aguardando", label: "Aguardando resposta" },
  { value: "respondidos", label: "Respondidos" },
  { value: "encerrados", label: "Encerrados" },
];

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Fila da central de atendimento (ADMIN e OPERADOR_PRODUCAO). */
export default async function SupportQueuePage({
  searchParams,
}: PageProps<"/adm/atendimento">) {
  const user = await guardArea("adm", "/adm/atendimento");
  const { filtro } = await searchParams;
  const filter = FILTERS.find((f) => f.value === filtro)?.value ?? "aguardando";
  const tickets = await listSupportQueue(user, filter);
  return (
    <div className="stack">
      <h1>Atendimento</h1>
      <p className="muted">
        Prazo de resposta: {RESPONSE_DAYS} dias desde a última mensagem do
        cliente; o alerta aparece no {ALERT_DAYS}º dia.
      </p>
      <nav aria-label="Filtro dos chamados" className="chips chips-start">
        {FILTERS.map((f) => (
          <Link
            key={f.value}
            href={`/adm/atendimento?filtro=${f.value}`}
            aria-current={f.value === filter ? "page" : undefined}
          >
            {f.label}
          </Link>
        ))}
      </nav>
      {tickets.length === 0 ? (
        <p>Nenhum chamado aqui.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">Chamados</caption>
            <thead>
              <tr>
                <th scope="col">Protocolo</th>
                <th scope="col">Assunto</th>
                <th scope="col">Cliente</th>
                <th scope="col">Pedido</th>
                <th scope="col">Situação</th>
                <th scope="col">Prazo</th>
              </tr>
            </thead>
            <tbody>
              {tickets.map((t) => (
                <tr key={t.id}>
                  <td>
                    <Link href={`/adm/atendimento/A${t.number}`}>
                      {formatProtocol(t.number)}
                    </Link>
                  </td>
                  <td>{SUBJECT_LABELS[t.subject]}</td>
                  <td>
                    {t.name}
                    {!t.customerId && (
                      <span className="product-meta"> (sem conta)</span>
                    )}
                  </td>
                  <td>
                    {t.orderNumber ? formatOrderNumber(t.orderNumber) : "—"}
                  </td>
                  <td>{STATUS_LABELS[t.status]}</td>
                  <td>
                    {t.awaitingSince
                      ? dateFormat.format(responseDeadline(t.awaitingSince))
                      : "—"}{" "}
                    <UrgencyBadge urgency={t.urgency} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
