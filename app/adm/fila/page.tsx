import type { Metadata } from "next";
import Link from "next/link";
import { listDeadLetters } from "@/modules/audit";
import { ConfirmForm } from "../../_components/confirm-form";
import {
  discardDeadLetterAction,
  retryDeadLetterAction,
} from "../../_lib/audit-actions";
import { guardRoles } from "../../_lib/guard";

export const metadata: Metadata = { title: "Fila de eventos | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "America/Sao_Paulo",
});

/** Pedido ligado ao evento (quase todos levam `orderId` no payload). */
const orderIdOf = (payload: object) => {
  const id = (payload as { orderId?: unknown }).orderId;
  return typeof id === "string" && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
};

export default async function DeadLetterPage({
  searchParams,
}: PageProps<"/adm/fila">) {
  const user = await guardRoles("adm", ["ADMIN"], "/adm/fila");
  const status =
    (await searchParams).status === "resolvidos" ? "resolvidos" : "pendentes";
  const { events, pending } = await listDeadLetters(user, status);

  return (
    <div className="stack">
      <h1>Fila de eventos</h1>
      <p className="product-meta">
        Eventos que falharam em todas as tentativas do worker (dead letter).
        Corrija a causa e reprocesse, ou resolva fora do sistema (ex.: reembolso
        no painel do Mercado Pago) e encerre com o que foi feito.
      </p>
      <nav aria-label="Filtrar eventos" className="chips chips-start">
        <Link
          href="/adm/fila"
          aria-current={status === "pendentes" ? "page" : undefined}
        >
          Pendentes <span className="count">{pending}</span>
        </Link>
        <Link
          href="/adm/fila?status=resolvidos"
          aria-current={status === "resolvidos" ? "page" : undefined}
        >
          Encerrados
        </Link>
      </nav>
      {events.length === 0 ? (
        <p className="empty">
          {status === "pendentes"
            ? "Nenhum evento parado. A fila está em dia."
            : "Nenhum evento encerrado pela equipe."}
        </p>
      ) : (
        <ul className="dead-letters">
          {events.map((event) => {
            const orderId = orderIdOf(event.payload);
            return (
              <li key={event.id} className="card stack">
                <h2 className="h3">{event.type}</h2>
                <p className="product-meta">
                  Versão {event.version} · publicado em{" "}
                  {dateTime.format(event.occurredAt)} · {event.attempts}{" "}
                  tentativas · parado em{" "}
                  {dateTime.format(event.deadLetteredAt!)}
                  {event.processedAt &&
                    ` · encerrado em ${dateTime.format(event.processedAt)}`}
                  {orderId && (
                    <>
                      {" · "}
                      <Link href={`/adm/pedidos/${orderId}`}>ver pedido</Link>
                    </>
                  )}
                </p>
                <p className="field-error">{event.lastError}</p>
                <details>
                  <summary>Conteúdo do evento</summary>
                  <pre className="audit-json">
                    {JSON.stringify(event.payload, null, 2)}
                  </pre>
                </details>
                {status === "pendentes" && (
                  <div className="dead-letter-actions">
                    <ConfirmForm
                      action={retryDeadLetterAction}
                      fields={{ eventId: event.id }}
                      submitLabel="Reprocessar"
                      confirmTitle={`Reprocessar ${event.type}?`}
                      confirmText={
                        <p>
                          O evento volta para a fila com as tentativas zeradas.
                          Os passos que já deram certo não se repetem. Faça isso
                          depois de corrigir a causa do erro.
                        </p>
                      }
                    />
                    <ConfirmForm
                      action={discardDeadLetterAction}
                      fields={{ eventId: event.id }}
                      submitLabel="Encerrar sem reprocessar"
                      confirmTitle={`Encerrar ${event.type}?`}
                      confirmText={
                        <p>
                          O evento sai da fila e não é mais tentado. O que você
                          escreveu fica na auditoria.
                        </p>
                      }
                    >
                      <div className="field">
                        <label htmlFor={`reason-${event.id}`}>
                          O que foi feito
                        </label>
                        <textarea
                          id={`reason-${event.id}`}
                          name="reason"
                          required
                          minLength={3}
                          maxLength={300}
                          rows={2}
                        />
                      </div>
                    </ConfirmForm>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
