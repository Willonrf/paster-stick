import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Conta excluída | Paster Stick" };

export default function AccountClosedPage() {
  return (
    <div className="stack narrow">
      <h1>Sua conta foi excluída</h1>
      <p>
        Apagamos seu nome, e-mail e dados de acesso. Os pedidos ficam guardados
        sem o seu e-mail, só pelo tempo que a lei exige.
      </p>
      <p>
        <Link href="/clientzone">Voltar para a loja</Link>
      </p>
    </div>
  );
}
