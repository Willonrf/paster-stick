"use client";

import { useState, useTransition, type ChangeEvent } from "react";
import { useRouter } from "next/navigation";
import type { Framing } from "@/shared/framing";
import type { StickerFormat } from "@/shared/sticker-format";
import {
  FramingEditor,
  readEditableFile,
  type EditableFile,
} from "../../../_components/framing-editor";
import { uploadDirect } from "../../../_lib/direct-upload";
import {
  attachHouseArtAction,
  requestHouseArtUploadAction,
} from "../../../_lib/house-art-actions";

const ACCEPT = ".png,.pdf,.svg,image/png,application/pdf,image/svg+xml";

/**
 * Arte do produto da casa: o mesmo editor das artes de artista (enquadrar,
 * girar, dpi, prévia por material e, no contorno, a linha de corte com a
 * borda branca). O arquivo vai direto ao storage e o servidor confere.
 */
export function HouseArtForm({
  productId,
  format,
  hint,
  replacing,
  hasImage,
}: {
  productId: string;
  format: StickerFormat;
  hint: string;
  /** Já tem arte: o envio troca o arquivo. */
  replacing: boolean;
  /** Produto já tem imagem de vitrine (mockup ou a gerada). */
  hasImage: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [chosen, setChosen] = useState<{
    file: File;
    editable: EditableFile | null;
  } | null>(null);
  const [framing, setFraming] = useState<Framing | null>(null);

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    setFraming(null);
    setError(null);
    setChosen(file ? { file, editable: await readEditableFile(file) } : null);
  }

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (!chosen) {
      setError("Escolha o arquivo da arte.");
      return;
    }
    setError(null);
    startTransition(async () => {
      setProgress("Enviando o arquivo…");
      const target = await uploadDirect(
        chosen.file,
        requestHouseArtUploadAction,
      );
      if ("error" in target) {
        setProgress(null);
        setError(target.error);
        return;
      }
      setProgress("Conferindo proporção e resolução…");
      const result = await attachHouseArtAction({
        productId,
        fileKey: target.key,
        framing: chosen.editable ? framing : null,
        useShowcase: form.get("vitrine") === "on",
      });
      setProgress(null);
      if ("error" in result) {
        setError(result.error);
        return;
      }
      setChosen(null);
      event.currentTarget?.reset();
      router.refresh();
      setProgress(
        "Arte enviada. O arquivo de impressão e a vitrine ficam prontos em instantes.",
      );
    });
  }

  return (
    <form onSubmit={onSubmit} className="stack artwork-form" noValidate>
      <div className="field">
        <label htmlFor="arte-casa">
          {replacing ? "Trocar o arquivo da arte" : "Arquivo da arte"}
        </label>
        <input
          id="arte-casa"
          name="arquivo"
          type="file"
          accept={ACCEPT}
          required
          aria-describedby="arte-casa-hint"
          onChange={onFile}
        />
        <p className="field-hint" id="arte-casa-hint">
          PNG, PDF ou SVG, até 50 MB. No PNG e no SVG você enquadra a arte aqui;
          o PDF vai inteiro, na proporção do formato. {hint}
        </p>
      </div>
      {chosen?.editable && (
        <fieldset className="stack">
          <legend>Enquadramento</legend>
          <FramingEditor
            key={`${chosen.file.name}:${chosen.file.size}:${chosen.file.lastModified}`}
            file={chosen.file}
            editable={chosen.editable}
            format={format}
            onChange={setFraming}
          />
        </fieldset>
      )}
      <label className="check">
        <input type="checkbox" name="vitrine" defaultChecked={!hasImage} />
        Usar a imagem gerada da arte (com a marca d&apos;água) como imagem de
        vitrine do produto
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
