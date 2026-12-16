import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "../_components/action-form";
import { requestPasswordResetAction } from "../_lib/auth-actions";

export const metadata: Metadata = {
  title: "Esqueci a senha | Paster Stick",
  robots: { index: false },
};

export default function ForgotPasswordPage() {
  return (
    <main id="conteudo" tabIndex={-1} className="auth">
      <Link href="/" className="logo">
        Paster Stick
      </Link>
      <div className="card stack">
        <h1>Esqueci a senha</h1>
        <p className="field-hint">
          Informe o e-mail da conta. Enviamos um link para você criar uma senha
          nova. Contas da equipe sem verificação em duas etapas recuperam o
          acesso pelo atendimento.
        </p>
        <ActionForm
          action={requestPasswordResetAction}
          submitLabel="Enviar link"
        >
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
        </ActionForm>
        <p>
          Lembrou? <Link href="/entrar">Voltar para o login</Link>
        </p>
      </div>
    </main>
  );
}
