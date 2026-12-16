"use client";

import { useCallback, useState, type ChangeEvent } from "react";
import type { Framing } from "@/shared/framing";
import type { StickerFormat } from "@/shared/sticker-format";
import {
  FramingEditor,
  readEditableFile,
  type EditableFile,
} from "../../_components/framing-editor";

export const ART_ACCEPT =
  ".png,.pdf,.svg,image/png,application/pdf,image/svg+xml";

/** Arquivo escolhido e o enquadramento (null no PDF, que vai inteiro). */
export interface ChosenArt {
  file: File;
  framing: Framing | null;
}

/**
 * Campo da arte do produto da casa: o arquivo e, no PNG e no SVG, o mesmo
 * editor das artes de artista (enquadrar, girar, dpi, prévia por material e,
 * no contorno, a linha de corte com a borda branca).
 */
export function ArtFileField({
  id,
  label,
  format,
  hint,
  required = false,
  onChange,
}: {
  id: string;
  label: string;
  format: StickerFormat;
  /** Dica do formato (arte-mestre e pixels mínimos), vinda do servidor. */
  hint: string;
  required?: boolean;
  /** Precisa ser estável (ex.: um setState): o editor avisa a cada mudança. */
  onChange: (art: ChosenArt | null) => void;
}) {
  const [chosen, setChosen] = useState<{
    file: File;
    editable: EditableFile | null;
  } | null>(null);
  const file = chosen?.file;
  // Estável: o editor chama a cada render em que o recorte muda
  const onFraming = useCallback(
    (framing: Framing) => {
      if (file) onChange({ file, framing });
    },
    [file, onChange],
  );

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) {
      setChosen(null);
      onChange(null);
      return;
    }
    const editable = await readEditableFile(file);
    setChosen({ file, editable });
    // Sem editor (PDF), a arte vai inteira; com editor, o recorte chega dele
    onChange({ file, framing: null });
  }

  return (
    <>
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <input
          id={id}
          name="arquivo"
          type="file"
          accept={ART_ACCEPT}
          required={required}
          aria-describedby={`${id}-hint`}
          onChange={onFile}
        />
        <p className="field-hint" id={`${id}-hint`}>
          PNG, PDF ou SVG, até 50 MB. No PNG e no SVG você enquadra a arte aqui;
          o PDF vai inteiro, na proporção do formato. {hint}
        </p>
      </div>
      {chosen?.editable && (
        <fieldset className="stack">
          <legend>Enquadramento</legend>
          <FramingEditor
            key={`${chosen.file.name}:${chosen.file.size}:${chosen.file.lastModified}:${format}`}
            file={chosen.file}
            editable={chosen.editable}
            format={format}
            onChange={onFraming}
          />
        </fieldset>
      )}
    </>
  );
}
