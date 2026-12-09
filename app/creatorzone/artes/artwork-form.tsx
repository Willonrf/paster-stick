"use client";

import { useState, useTransition, type FormEvent } from "react";
import {
  requestArtworkUploadAction,
  resubmitArtworkAction,
  submitArtworkAction,
} from "../../_lib/artwork-actions";

export interface FormatOption {
  value: string;
  label: string;
  /** Medidas da arte-mestre (com sangria) e pixels mínimos do PNG. */
  hint: string;
}

const ACCEPT = ".png,.pdf,.svg,image/png,application/pdf,image/svg+xml";

/**
 * Envio da arte: o arquivo vai do navegador direto ao storage (URL
 * assinada) e só depois o servidor confere o conteúdo e cria o envio.
 */
export function ArtworkForm({
  formats,
  license,
  licenseVersion,
  declaration,
  resubmit,
}: {
  formats: FormatOption[];
  license: readonly string[];
  licenseVersion: string;
  declaration: string;
  /** Reenvio após ajustes: arte e versão vistas na tela. */
  resubmit?: { artworkId: string; version: number; formatHint: string };
}) {
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [format, setFormat] = useState(formats[0]?.value ?? "");
  const hint = resubmit
    ? resubmit.formatHint
    : formats.find((f) => f.value === format)?.hint;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const file = form.get("arquivo");
    if (!(file instanceof File) || file.size === 0) {
      setError("Escolha o arquivo da arte.");
      return;
    }
    setError(null);
    startTransition(async () => {
      setProgress("Enviando o arquivo…");
      const target = await requestArtworkUploadAction({
        contentType: file.type,
        size: file.size,
      });
      if ("error" in target) {
        setProgress(null);
        setError(target.error);
        return;
      }
      const put = await fetch(target.url, {
        method: "PUT",
        headers: target.headers,
        body: file,
      }).catch(() => null);
      if (!put?.ok) {
        setProgress(null);
        setError("Não foi possível enviar o arquivo. Tente de novo.");
        return;
      }
      setProgress("Conferindo proporção e resolução…");
      const terms = {
        fileKey: target.key,
        authorshipDeclared: form.get("autoria") === "on",
        licenseVersion: form.get("licenca") === "on" ? licenseVersion : "",
      };
      const result = resubmit
        ? await resubmitArtworkAction({
            artworkId: resubmit.artworkId,
            version: resubmit.version,
            ...terms,
          })
        : await submitArtworkAction({
            title: String(form.get("titulo") ?? ""),
            description: String(form.get("descricao") ?? ""),
            format,
            ...terms,
          });
      // Deu certo: a action redireciona para a página da arte
      setProgress(null);
      if (result?.error) setError(result.error);
    });
  }

  return (
    <form onSubmit={onSubmit} className="stack artwork-form" noValidate>
      {!resubmit && (
        <>
          <div className="field">
            <label htmlFor="titulo">Título da arte</label>
            <input
              id="titulo"
              name="titulo"
              required
              minLength={2}
              maxLength={80}
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label htmlFor="descricao">Descrição (opcional)</label>
            <textarea
              id="descricao"
              name="descricao"
              rows={3}
              maxLength={1000}
              aria-describedby="descricao-hint"
            />
            <p className="field-hint" id="descricao-hint">
              Conte a história da arte: aparece na página do adesivo.
            </p>
          </div>
          <div className="field">
            <label htmlFor="formato">Formato do adesivo</label>
            <select
              id="formato"
              name="formato"
              value={format}
              onChange={(e) => setFormat(e.target.value)}
              aria-describedby="formato-hint"
            >
              {formats.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
        </>
      )}
      <div className="field">
        <label htmlFor="arquivo">
          {resubmit ? "Nova versão do arquivo" : "Arquivo da arte"}
        </label>
        <input
          id="arquivo"
          name="arquivo"
          type="file"
          accept={ACCEPT}
          required
          aria-describedby="formato-hint"
        />
        <p className="field-hint" id="formato-hint">
          PNG, PDF ou SVG, até 50 MB. {hint}
        </p>
      </div>

      <details className="terms">
        <summary>Licença de uso da arte (versão {licenseVersion})</summary>
        <ul>
          {license.map((clause) => (
            <li key={clause}>{clause}</li>
          ))}
        </ul>
      </details>
      <label className="check">
        <input type="checkbox" name="licenca" required />
        Li e aceito a licença de uso desta arte
      </label>
      <label className="check">
        <input type="checkbox" name="autoria" required />
        {declaration}
      </label>

      {error && (
        <p className="alert alert-accent" role="alert">
          {error}
        </p>
      )}
      <p className="product-meta" role="status">
        {progress}
      </p>
      <p>
        <button type="submit" className="btn btn-cta" disabled={pending}>
          {pending ? "Enviando…" : resubmit ? "Reenviar arte" : "Enviar arte"}
        </button>
      </p>
    </form>
  );
}
