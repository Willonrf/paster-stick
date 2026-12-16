import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Acesso negado | Paster Stick" };

export default function AccessDeniedPage() {
  return (
    <main id="conteudo" tabIndex={-1} className="building">
      <span className="badge">Acesso negado</span>
      <h1>Esta área não está disponível para a sua conta.</h1>
      <p className="lead">
        Se você acha que deveria ter acesso, fale com a equipe da Paster Stick.
      </p>
      <Link href="/conta" className="btn btn-cta">
        Ir para minha conta
      </Link>
    </main>
  );
}
