import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "../_components/action-form";
import { headers } from "next/headers";
import { getCurrentUser } from "@/modules/identity";
import { safeNext } from "../_lib/access";
import { magicLinkAction, signInAction } from "../_lib/auth-actions";

export const metadata: Metadata = { title: "Entrar | Paster Stick" };

export default async function SignInPage({
  searchParams,
}: PageProps<"/entrar">) {
  const { proximo, reautenticar, senha } = await searchParams;
  const next = safeNext(proximo);
  // Ação sensível com login antigo: confirma o acesso com a mesma conta
  const reauth =
    reautenticar === "1" ? await getCurrentUser(await headers()) : null;
  return (
    <main id="conteudo" tabIndex={-1} className="auth">
      <Link href="/" className="logo">
        Paster Stick
      </Link>
      <div className="card stack">
        <h1>{reauth ? "Confirme seu acesso" : "Entrar"}</h1>
        {senha === "redefinida" && !reauth && (
          <p role="status" className="alert">
            Senha nova salva. Entre com ela para continuar.
          </p>
        )}
        {reauth && (
          <p role="status" className="alert">
            Por segurança, esta ação pede um login recente. Digite sua senha
            {reauth.twoFactorEnabled ? " e o código do autenticador" : ""} para
            continuar.
          </p>
        )}
        <ActionForm action={signInAction} submitLabel="Entrar">
          <input type="hidden" name="proximo" value={next} />
          <div className="field">
            <label htmlFor="email">E-mail</label>
            <input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              defaultValue={reauth?.email}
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
        <p>
          <Link href="/esqueci-a-senha">Esqueci a senha</Link>
        </p>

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
