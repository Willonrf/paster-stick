import type { Metadata } from "next";

export const metadata: Metadata = { title: "Painel | Paster Stick" };

export default function AdminHome() {
  return (
    <div className="stack">
      <h1>Painel administrativo</h1>
      <p className="lead">Em breve: pedidos, produção, curadoria e catálogo.</p>
    </div>
  );
}
