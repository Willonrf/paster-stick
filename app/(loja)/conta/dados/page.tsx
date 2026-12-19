import type { Metadata } from "next";
import Link from "next/link";
import { RECENT_LOGIN_MINUTES } from "@/modules/identity";
import { ActionForm } from "../../../_components/action-form";
import {
  changeEmailAction,
  updateNameAction,
} from "../../../_lib/account-actions";
import { guardArea } from "../../../_lib/guard";

export const metadata: Metadata = { title: "Meus dados | Paster Stick" };

/** Nome e e-mail da conta (L2). */
export default async function AccountDataPage({
  searchParams,
}: PageProps<"/conta/dados">) {
  const user = await guardArea("conta", "/conta/dados");
  const { email, error } = await searchParams;
  // Volta do link de confirmação (o Better Auth acrescenta ?error= se falhou)
  const changed = email === "alterado";
  const linkFailed = changed && typeof error === "string";

  return (
    <div className="stack narrow">
      <p>
        <Link href="/conta">← Minha conta</Link>
      </p>
      <h1>Meus dados</h1>
      {changed && !linkFailed && (
        <p className="alert" role="status">
          E-mail alterado. A partir de agora, é com ele que você entra.
        </p>
      )}
      {linkFailed && (
        <p className="field-error" role="alert">
          O link de confirmação é inválido ou já venceu. Peça a troca de novo.
        </p>
      )}

      <section className="card stack" aria-labelledby="nome">
        <h2 id="nome" className="h3">
          Nome
        </h2>
        <ActionForm
          action={updateNameAction}
          submitLabel="Salvar o nome"
          variant="outline"
        >
          <div className="field">
            <label htmlFor="name">Nome</label>
            <input
              id="name"
              name="name"
              autoComplete="name"
              defaultValue={user.name}
              maxLength={100}
              required
            />
          </div>
        </ActionForm>
        <p className="field-hint">
          Os pedidos já feitos continuam com o nome da época da compra.
        </p>
      </section>

      <section className="card stack" aria-labelledby="email">
        <h2 id="email" className="h3">
          E-mail
        </h2>
        <p>
          E-mail da conta: <strong>{user.email}</strong>
          {!user.emailVerified && " (ainda não confirmado)"}
        </p>
        <p>
          Para trocar, informe o novo: mandamos um link para ele, e a conta só
          muda depois da confirmação. Se você entrou há mais de{" "}
          {RECENT_LOGIN_MINUTES} minutos, pediremos a senha de novo.
        </p>
        <ActionForm
          action={changeEmailAction}
          submitLabel="Trocar o e-mail"
          variant="outline"
        >
          <div className="field">
            <label htmlFor="new-email">Novo e-mail</label>
            <input
              id="new-email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </div>
        </ActionForm>
      </section>
    </div>
  );
}
