import type { Metadata } from "next";
import Link from "next/link";
import {
  ARTWORK_STATUS_LABELS,
  REVIEW_QUEUES,
  listReviewQueue,
  type ReviewQueue,
} from "@/modules/curation";
import { FORMAT_LABELS } from "@/shared/sticker-format";
import { guardRoles } from "../../_lib/guard";

export const metadata: Metadata = { title: "Curadoria | Paster Stick" };

const QUEUE_LABELS: Record<ReviewQueue, string> = {
  revisar: "Para revisar",
  ajustes: "Aguardando ajustes",
  aprovadas: "Aprovadas",
  rejeitadas: "Rejeitadas",
};

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const isQueue = (value: unknown): value is ReviewQueue =>
  typeof value === "string" && Object.hasOwn(REVIEW_QUEUES, value);

export default async function ReviewQueuePage({
  searchParams,
}: PageProps<"/adm/curadoria">) {
  const { fila } = await searchParams;
  const queue = isQueue(fila) ? fila : "revisar";
  // Repetido do layout: a página renderiza em paralelo com ele
  const user = await guardRoles("adm", ["ADMIN"], "/adm/curadoria");
  const { items, totals } = await listReviewQueue(user, queue);

  return (
    <div className="stack">
      <h1>Curadoria</h1>
      <p className="muted">
        Confira autoria humana, originalidade e o arquivo de impressão. Quem
        enviou antes aparece primeiro.
      </p>
      <nav aria-label="Filas da curadoria" className="chips chips-start">
        {(Object.keys(REVIEW_QUEUES) as ReviewQueue[]).map((name) => (
          <Link
            key={name}
            href={
              name === "revisar"
                ? "/adm/curadoria"
                : `/adm/curadoria?fila=${name}`
            }
            aria-current={queue === name ? "page" : undefined}
          >
            {QUEUE_LABELS[name]} <span className="count">{totals[name]}</span>
          </Link>
        ))}
      </nav>
      {items.length === 0 ? (
        <p className="empty">Nenhuma arte nesta fila.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">
              {QUEUE_LABELS[queue]} ({items.length})
            </caption>
            <thead>
              <tr>
                <th scope="col">Arte</th>
                <th scope="col">Artista</th>
                <th scope="col">Enviada em</th>
                <th scope="col">Situação</th>
              </tr>
            </thead>
            <tbody>
              {items.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link href={`/adm/curadoria/${a.id}`}>{a.title}</Link>
                    <br />
                    <span className="product-meta">
                      {FORMAT_LABELS[a.format]}
                      {a.submissions > 1 && ` · versão ${a.submissions}`}
                    </span>
                  </td>
                  <td>
                    {a.artistName}
                    <br />
                    <span className="product-meta">{a.artistEmail}</span>
                  </td>
                  <td>
                    {a.submittedAt ? dateTime.format(a.submittedAt) : "—"}
                  </td>
                  <td>
                    <span
                      className={`status status-arte-${a.status.toLowerCase()}`}
                    >
                      {ARTWORK_STATUS_LABELS[a.status]}
                    </span>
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
