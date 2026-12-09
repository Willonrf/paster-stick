"use client";

/** Abre o diálogo de impressão do sistema (a folha sai sozinha, em A4). */
export function PrintButton() {
  return (
    <button
      type="button"
      className="btn btn-primary"
      onClick={() => window.print()}
    >
      Imprimir folha
    </button>
  );
}
