import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "../_components/action-form";
import { safeNext } from "../_lib/access";
import { signUpAction } from "../_lib/auth-actions";

export const metadata: Metadata = { title: "Criar conta | Paster Stick" };

export default async function SignUpPage({
  searchParams,
}: PageProps<"/cadastro">) {
  const next = safeNext((await searchParams).proximo);
  return (
    <main id="conteudo" tabIndex={-1} className="auth">
      <Link href="/" className="logo">
        Paster Stick
      </Link>
      <div className="card stack">
        <h1>Criar conta</h1>
        <ActionForm action={signUpAction} submitLabel="Criar conta">
          <input type="hidden" name="proximo" value={next} />
          <div className="field">
            <label htmlFor="name">Nome</label>
            <input id="name" name="name" autoComplete="name" required />
          </div>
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
              autoComplete="new-password"
              minLength={10}
              aria-describedby="password-hint"
              required
            />
            <p id="password-hint" className="field-hint">
              Mínimo de 10 caracteres.
            </p>
          </div>
        </ActionForm>
        <p>
          Já tem conta?{" "}
          <Link href={`/entrar?proximo=${encodeURIComponent(next)}`}>
            Entrar
          </Link>
        </p>
      </div>
    </main>
  );
}
