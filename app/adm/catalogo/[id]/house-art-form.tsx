"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { StickerFormat } from "@/shared/sticker-format";
import { uploadDirect } from "../../../_lib/direct-upload";
import {
  attachHouseArtAction,
  requestHouseArtUploadAction,
} from "../../../_lib/house-art-actions";
import { ArtFileField, type ChosenArt } from "../art-file-field";

/**
 * Arte do produto da casa: o arquivo vai direto ao storage e o servidor
 * confere proporção e resolução. A vitrine passa a ser a gerada da arte.
 */
export function HouseArtForm({
  productId,
  format,
  hint,
  replacing,
}: {
  productId: string;
  format: StickerFormat;
  hint: string;
  /** Já tem arte: o envio troca o arquivo. */
  replacing: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [art, setArt] = useState<ChosenArt | null>(null);
  // Arquivo novo depois do envio: o campo volta vazio
  const [fieldKey, setFieldKey] = useState(0);

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!art) {
      setError("Escolha o arquivo da arte.");
      return;
    }
    setError(null);
    startTransition(async () => {
      setProgress("Enviando o arquivo…");
      const target = await uploadDirect(art.file, requestHouseArtUploadAction);
      if ("error" in target) {
        setProgress(null);
        setError(target.error);
        return;
      }
      setProgress("Conferindo proporção e resolução…");
      const result = await attachHouseArtAction({
        productId,
        fileKey: target.key,
        framing: art.framing,
      });
      setProgress(null);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setArt(null);
      setFieldKey((k) => k + 1);
      router.refresh();
      setProgress(
        "Arte enviada. O arquivo de impressão e a vitrine ficam prontos em instantes.",
      );
    });
  }

  return (
    <form onSubmit={onSubmit} className="stack artwork-form" noValidate>
      <ArtFileField
        key={fieldKey}
        id="arte-casa"
        label={replacing ? "Trocar o arquivo da arte" : "Arquivo da arte"}
        format={format}
        hint={hint}
        required
        onChange={setArt}
      />
      {error && (
        <p className="alert alert-accent" role="alert">
          {error}
        </p>
      )}
      <p className="product-meta" role="status">
        {progress}
      </p>
      <p>
        <button type="submit" className="btn btn-primary" disabled={pending}>
          {pending
            ? "Enviando…"
            : replacing
              ? "Trocar a arte"
              : "Enviar a arte"}
        </button>
      </p>
    </form>
  );
}
