import type { Metadata } from "next";

export const metadata: Metadata = { title: "Creatorzone | Paster Stick" };

export default function CreatorHome() {
  return (
    <div className="stack">
      <h1>Sua área de artista</h1>
      <p className="lead">
        Em breve: envio de artes, curadoria, vendas e repasses.
      </p>
    </div>
  );
}
