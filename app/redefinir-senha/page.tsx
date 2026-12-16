import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "../_components/action-form";
import { resetPasswordAction } from "../_lib/auth-actions";

export const metadata: Metadata = {
  title: "Criar uma senha nova | Paster Stick",
  robots: { index: false },
  // O token está na URL: não vaza para outro site pelo Referer
  referrer: "no-referrer",
};

export default async function ResetPasswordPage({
  searchParams,
}: PageProps<"/redefinir-senha">) {
  const { token } = await searchParams;
  const value = typeof token === "string" ? token : "";
  return (
    <main id="conteudo" tabIndex={-1} className="auth">
      <Link href="/" className="logo">
        Paster Stick
      </Link>
      <div className="card stack">
        <h1>Criar uma senha nova</h1>
        {value ? (
          <>
            <p className="field-hint">
              Ao salvar, todos os acessos abertos da conta são encerrados e você
              entra de novo com a senha nova.
            </p>
            <ActionForm action={resetPasswordAction} submitLabel="Salvar senha">
              <input type="hidden" name="token" value={value} />
              <div className="field">
                <label htmlFor="password">Senha nova</label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  maxLength={128}
                  aria-describedby="password-hint"
                  required
                />
                <p id="password-hint" className="field-hint">
                  Ao menos 10 caracteres.
                </p>
              </div>
              <div className="field">
                <label htmlFor="confirm">Repita a senha nova</label>
                <input
                  id="confirm"
                  name="confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                />
              </div>
            </ActionForm>
          </>
        ) : (
          <p role="alert" className="field-error">
            Este link está incompleto. Peça um novo em{" "}
            <Link href="/esqueci-a-senha">Esqueci a senha</Link>.
          </p>
        )}
      </div>
    </main>
  );
}
