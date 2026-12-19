import type { TicketMessage } from "@/modules/support";

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

/** Conversa do chamado; notas internas só aparecem na tela da equipe. */
export function TicketThread({
  messages,
  customerLabel,
}: {
  messages: TicketMessage[];
  customerLabel: string;
}) {
  return (
    <ol className="ticket-thread">
      {messages.map((m) => (
        <li
          key={m.id}
          className={`ticket-message${m.author === "EQUIPE" ? " staff" : ""}${m.internal ? " internal" : ""}`}
        >
          <p className="product-meta">
            <strong>
              {m.internal
                ? "Nota interna"
                : m.author === "EQUIPE"
                  ? "Paster Stick"
                  : customerLabel}
            </strong>{" "}
            · {dateTime.format(m.createdAt)}
          </p>
          <p className="ticket-body">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}
