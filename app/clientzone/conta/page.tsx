import type { Metadata } from "next";
import Link from "next/link";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = { title: "Minha conta | Paster Stick" };

export default async function AccountPage() {
  const user = await guardArea("conta", "/clientzone/conta");
  return (
    <div className="stack">
      <h1>Olá, {user.name.split(" ")[0]}!</h1>
      <p className="lead">Seus pedidos aparecerão aqui em breve.</p>
      <div className="card stack">
        <h2>Segurança</h2>
        <p>
          Verificação em duas etapas:{" "}
          <strong>{user.twoFactorEnabled ? "ativa" : "desativada"}</strong>
        </p>
        <Link href="/clientzone/conta/seguranca">Gerenciar segurança</Link>
      </div>
    </div>
  );
}
