import type { Metadata } from "next";
import Link from "next/link";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = { title: "Minha conta | Paster Stick" };

export default async function AccountPage() {
  const user = await guardArea("conta", "/clientzone/conta");
  return (
    <div className="stack">
      <h1>Olá, {user.name.split(" ")[0]}!</h1>
      <div className="card stack">
        <h2>Pedidos</h2>
        <p>Acompanhe o pagamento, a produção e a entrega.</p>
        <Link href="/clientzone/conta/pedidos">Ver meus pedidos</Link>
      </div>
      <div className="card stack">
        <h2>Segurança</h2>
        <p>
          Verificação em duas etapas:{" "}
          <strong>{user.twoFactorEnabled ? "ativa" : "desativada"}</strong>
        </p>
        <Link href="/clientzone/conta/seguranca">Gerenciar segurança</Link>
      </div>
      <div className="card stack">
        <h2>Privacidade</h2>
        <p>Baixe os seus dados ou exclua a sua conta.</p>
        <Link href="/clientzone/conta/privacidade">Privacidade e dados</Link>
      </div>
    </div>
  );
}
