"use client";

import { useState, useTransition } from "react";
import { exportMyDataAction } from "../../../_lib/privacy-actions";

/** Gera o JSON no servidor e baixa no navegador (nada fica guardado). */
export function ExportButton() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  return (
    <div className="stack">
      <p>
        <button
          type="button"
          className="btn btn-outline"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              setError(null);
              const result = await exportMyDataAction();
              if (!result.json) {
                setError(result.error ?? "Não foi possível gerar o arquivo.");
                return;
              }
              const url = URL.createObjectURL(
                new Blob([result.json], { type: "application/json" }),
              );
              const link = document.createElement("a");
              link.href = url;
              link.download = result.filename!;
              link.click();
              URL.revokeObjectURL(url);
              setDone(true);
            })
          }
        >
          {pending ? "Gerando…" : "Baixar meus dados"}
        </button>
      </p>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      {done && (
        <p className="alert" role="status">
          Arquivo gerado. Confira a pasta de downloads.
        </p>
      )}
    </div>
  );
}
