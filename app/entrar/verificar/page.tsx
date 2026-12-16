import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "../../_components/action-form";
import { safeNext } from "../../_lib/access";
import { verifyCodeAction } from "../../_lib/auth-actions";

export const metadata: Metadata = {
  title: "Verificação em duas etapas | Paster Stick",
};

export default async function VerifyPage({
  searchParams,
}: PageProps<"/entrar/verificar">) {
  const next = safeNext((await searchParams).proximo);
  return (
    <main id="conteudo" tabIndex={-1} className="auth">
      <Link href="/" className="logo">
        Paster Stick
      </Link>
      <div className="card stack">
        <h1>Verificação em duas etapas</h1>
        <p className="field-hint">
          Digite o código de 6 dígitos do seu aplicativo autenticador.
        </p>
        <ActionForm action={verifyCodeAction} submitLabel="Verificar">
          <input type="hidden" name="proximo" value={next} />
          <div className="field">
            <label htmlFor="code">Código</label>
            <input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              required
            />
          </div>
        </ActionForm>
      </div>
    </main>
  );
}
