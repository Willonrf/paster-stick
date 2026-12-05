import type { Metadata } from "next";
import Link from "next/link";
import Confetti from "./confetti";

export const metadata: Metadata = { title: "Em construção — Paster Stick" };

export default function EmConstrucao() {
  return (
    <main className="building">
      <Confetti />
      <span className="badge">Em breve</span>
      <h1>
        Projeto em construção, logo logo você poderá dar vida às suas artes
      </h1>
      <Link href="/" className="btn btn-cta">
        Voltar para o início
      </Link>
    </main>
  );
}
