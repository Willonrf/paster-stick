import type { Metadata } from "next";
import Link from "next/link";
import { ActionForm } from "../../_components/action-form";
import { resendVerificationAction } from "../../_lib/auth-actions";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = { title: "Minha conta | Paster Stick" };

export default async function AccountPage({
  searchParams,
}: PageProps<"/conta">) {
  const user = await guardArea("conta", "/conta");
  const { email, error } = await searchParams;
  // Volta do link de confirmação (Better Auth acrescenta ?error= se falhou)
  const linkFailed = email === "confirmado" && typeof error === "string";
  return (
    <div className="stack">
      <h1>Olá, {user.name.split(" ")[0]}!</h1>
      {email === "confirmado" && user.emailVerified && (
        <p role="status" className="alert">
          E-mail confirmado. Obrigado!
        </p>
      )}
      {!user.emailVerified && (
        <div className="card stack">
          <h2>Confirme seu e-mail</h2>
          {linkFailed && (
            <p role="alert" className="field-error">
              O link de confirmação é inválido ou já venceu. Peça um novo.
            </p>
          )}
          <p>
            Enviamos um link para <strong>{user.email}</strong>. É esse e-mail
            que recebe a confirmação dos pedidos e o rastreio. Não chegou? Olhe
            o spam ou peça outro.
          </p>
          <ActionForm
            action={resendVerificationAction}
            submitLabel="Reenviar o link"
            variant="outline"
          >
            {null}
          </ActionForm>
        </div>
      )}
      <div className="card stack">
        <h2>Pedidos</h2>
        <p>Acompanhe o pagamento, a produção e a entrega.</p>
        <Link href="/conta/pedidos">Ver meus pedidos</Link>
      </div>
      <div className="card stack">
        <h2>Atendimento</h2>
        <p>
          Dúvidas, trocas e arrependimento, com protocolo e resposta em até 5
          dias.
        </p>
        <Link href="/conta/atendimento">Ver meus chamados</Link>
      </div>
      <div className="card stack">
        <h2>Meus dados</h2>
        <p>
          Nome e e-mail da conta: <strong>{user.email}</strong>
        </p>
        <Link href="/conta/dados">Alterar nome ou e-mail</Link>
      </div>
      <div className="card stack">
        <h2>Endereços</h2>
        <p>Guarde os endereços de entrega para comprar mais rápido.</p>
        <Link href="/conta/enderecos">Gerenciar endereços</Link>
      </div>
      <div className="card stack">
        <h2>Segurança</h2>
        <p>
          Verificação em duas etapas:{" "}
          <strong>{user.twoFactorEnabled ? "ativa" : "desativada"}</strong>
        </p>
        <Link href="/conta/seguranca">Gerenciar segurança</Link>
      </div>
      <div className="card stack">
        <h2>Privacidade</h2>
        <p>Baixe os seus dados ou exclua a sua conta.</p>
        <Link href="/conta/privacidade">
          Baixar os dados ou excluir a conta
        </Link>
      </div>
    </div>
  );
}
