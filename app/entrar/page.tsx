import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "../_components/action-form";
import { safeNext } from "../_lib/access";
import { magicLinkAction, signInAction } from "../_lib/auth-actions";

export const metadata: Metadata = { title: "Entrar | Paster Stick" };

export default async function SignInPage({
  searchParams,
}: PageProps<"/entrar">) {
  const next = safeNext((await searchParams).proximo);
  return (
    <main className="auth">
      <Link href="/" className="logo">
        Paster Stick
      </Link>
      <div className="card stack">
        <h1>Entrar</h1>
        <ActionForm action={signInAction} submitLabel="Entrar">
          <input type="hidden" name="proximo" value={next} />
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </div>
          <div className="field">
            <label htmlFor="password">Senha</label>
            <input
              id="password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
        </ActionForm>

        <hr className="divider" />

        <h2>Prefere sem senha?</h2>
        <p className="field-hint">
          Enviamos um link de acesso para o seu e-mail. Contas da equipe entram
          só com senha e código do autenticador.
        </p>
        <ActionForm
          action={magicLinkAction}
          submitLabel="Enviar link"
          variant="outline"
        >
          <input type="hidden" name="proximo" value={next} />
          <div className="field">
            <label htmlFor="magic-email">E-mail para receber o link</label>
            <input
              id="magic-email"
              name="email"
              type="email"
              autoComplete="email"
              required
            />
          </div>
        </ActionForm>

        <p>
          Ainda não tem conta?{" "}
          <Link href={`/cadastro?proximo=${encodeURIComponent(next)}`}>
            Criar conta
          </Link>
        </p>
      </div>
    </main>
  );
}
