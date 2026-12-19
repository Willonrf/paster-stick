"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormFeedback } from "../../../_components/action-form";
import {
  openTicketAction,
  type OpenTicketState,
} from "../../../_lib/support-actions";

const WITHDRAWAL_HINTS = {
  no_prazo:
    "O pedido está dentro dos 7 dias do direito de arrependimento. Guarde os adesivos sem usar: respondemos com as instruções da devolução e, quando eles chegarem, devolvemos o valor pago, frete incluído.",
  fora_do_prazo:
    "Os 7 dias depois da entrega já passaram, mas vamos analisar o seu caso. Se for defeito, o prazo é de 90 dias (veja a política de trocas).",
  nao_entregue:
    "O pedido ainda não foi entregue. Enquanto ele não entra em impressão, você cancela sozinho na página do pedido; depois, os 7 dias contam a partir da entrega.",
} as const;

export function ContactForm({
  signedInAs,
  subjects,
  orders,
  defaults,
}: {
  signedInAs: { name: string; email: string } | null;
  subjects: { value: string; label: string }[];
  orders: { id: string; label: string }[];
  defaults: { subject: string; orderId: string };
}) {
  const [state, action, pending] = useActionState<OpenTicketState, FormData>(
    openTicketAction,
    {},
  );

  if (state.protocol) {
    return (
      <div className="card stack" role="status">
        <h2>Chamado {state.protocol} aberto</h2>
        <p>
          Enviamos o protocolo para <strong>{state.email}</strong>. A resposta
          chega no mesmo e-mail em até 5 dias.
        </p>
        {state.withdrawal && <p>{WITHDRAWAL_HINTS[state.withdrawal]}</p>}
        <p>
          {signedInAs ? (
            <Link href="/conta/atendimento">Ver meus chamados</Link>
          ) : (
            <Link href="/politicas/trocas">Trocas e devoluções</Link>
          )}
        </p>
      </div>
    );
  }

  return (
    <form action={action} className="stack">
      {signedInAs ? (
        <p className="muted">
          Você está escrevendo como <strong>{signedInAs.name}</strong> (
          {signedInAs.email}).
        </p>
      ) : (
        <>
          <div className="field">
            <label htmlFor="contact-name">Nome</label>
            <input
              id="contact-name"
              name="name"
              required
              minLength={2}
              maxLength={100}
              autoComplete="name"
            />
          </div>
          <div className="field">
            <label htmlFor="contact-email">E-mail</label>
            <input
              id="contact-email"
              name="email"
              type="email"
              required
              maxLength={254}
              autoComplete="email"
            />
          </div>
        </>
      )}
      <div className="field">
        <label htmlFor="contact-subject">Assunto</label>
        <select
          id="contact-subject"
          name="subject"
          required
          defaultValue={defaults.subject}
        >
          <option value="" disabled>
            Escolha o assunto
          </option>
          {subjects.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      {orders.length > 0 && (
        <div className="field">
          <label htmlFor="contact-order">Pedido (opcional)</label>
          <select
            id="contact-order"
            name="orderId"
            defaultValue={defaults.orderId}
          >
            <option value="">Nenhum</option>
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="contact-message">Mensagem</label>
        <textarea
          id="contact-message"
          name="message"
          required
          minLength={10}
          maxLength={5000}
          rows={6}
        />
      </div>
      {/* Campo-armadilha (L-c): escondido de quem usa o site; robô preenche */}
      <div className="trap" aria-hidden="true">
        <label htmlFor="contact-site">Site</label>
        <input id="contact-site" name="site" tabIndex={-1} autoComplete="off" />
      </div>
      <FormFeedback state={state} />
      <button className="btn btn-primary" disabled={pending}>
        {pending ? "Enviando…" : "Enviar mensagem"}
      </button>
    </form>
  );
}
