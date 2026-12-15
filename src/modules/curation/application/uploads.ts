import { randomUUID } from "node:crypto";
import { authorize, type CurrentUser } from "@/modules/identity";
import {
  detectFileKind,
  pdfPageSize,
  pngInfo,
  svgSize,
  type FileStorage,
} from "@/shared/storage";
import {
  ARTWORK_KINDS,
  checkDeclaredFile,
  checkUploadedFile,
  kindOfType,
  type ArtworkKind,
} from "../domain/artwork-file";
import { CurationError } from "../domain/errors";
import type { Framing } from "@/shared/framing";
import type { StickerFormat } from "@/shared/sticker-format";

/** Bytes lidos do começo do arquivo: tipo, dimensões e MediaBox do PDF. */
const HEAD_BYTES = 256 * 1024;

export interface ArtworkUpload {
  key: string;
  kind: ArtworkKind;
  size: number;
  width: number | null;
  height: number | null;
  framing: Framing | null;
}

/** Pasta de cada artista: ninguém confirma o arquivo de outra pessoa. */
const folderOf = (userId: string) => `artes/${userId}/`;
/** Artes da casa (produtos sem artista), enviadas pelo ADMIN. */
const HOUSE_FOLDER = "casa/";

export function makeArtworkUploads(deps: {
  storage: () => FileStorage;
  canSubmit: (actor: CurrentUser) => Promise<boolean>;
}) {
  const ready = async (actor: CurrentUser) => {
    authorize(actor, "creatorzone");
    if (!(await deps.canSubmit(actor))) {
      throw new CurationError(
        "Complete o cadastro e aceite o termo de parceria antes de enviar artes.",
      );
    }
  };

  return {
    /**
     * URL assinada para o navegador mandar o arquivo direto ao storage
     * (o arquivo não passa pelo nosso servidor). Vale 10 minutos.
     */
    async request(
      actor: CurrentUser,
      input: { contentType: string; size: number },
    ) {
      await ready(actor);
      return requestIn(folderOf(actor.id), input);
    },

    async inspect(
      actor: CurrentUser,
      key: string,
      format: StickerFormat,
      framing: Framing | null = null,
    ): Promise<ArtworkUpload> {
      await ready(actor);
      return inspectIn(folderOf(actor.id), key, format, framing);
    },

    /** Arte da casa (produto sem artista): só ADMIN, na pasta `casa/`. */
    async requestHouse(
      actor: CurrentUser,
      input: { contentType: string; size: number },
    ) {
      authorize(actor, ["ADMIN"]);
      return requestIn(HOUSE_FOLDER, input);
    },

    async inspectHouse(
      actor: CurrentUser,
      key: string,
      format: StickerFormat,
      framing: Framing | null = null,
    ): Promise<ArtworkUpload> {
      authorize(actor, ["ADMIN"]);
      return inspectIn(HOUSE_FOLDER, key, format, framing);
    },
  };

  async function requestIn(
    folder: string,
    input: { contentType: string; size: number },
  ) {
    const kind = checkDeclaredFile(input);
    const key = `${folder}${randomUUID()}.${ARTWORK_KINDS[kind].extension}`;
    const target = await deps.storage().uploadUrl({
      key,
      contentType: ARTWORK_KINDS[kind].type,
      size: input.size,
      expiresInSeconds: 600,
    });
    return { key, ...target };
  }

  /**
   * Confere o arquivo já enviado pelo conteúdo (tipo real, tamanho,
   * resolução). Arquivo recusado é apagado do storage.
   */
  async function inspectIn(
    folder: string,
    key: string,
    format: StickerFormat,
    framing: Framing | null,
  ): Promise<ArtworkUpload> {
    const name = key.slice(folder.length);
    if (
      !key.startsWith(folder) ||
      !/^[0-9a-f-]{36}\.(png|pdf|svg)$/.test(name)
    ) {
      throw new CurationError("Arquivo não encontrado.");
    }
    const storage = deps.storage();
    const stored = await storage.head(key);
    if (!stored) {
      throw new CurationError(
        "O envio do arquivo não terminou. Tente de novo.",
      );
    }
    const declared = kindOfType(stored.contentType ?? "");
    try {
      if (!declared)
        throw new CurationError("Envie a arte em PNG, PDF ou SVG.");
      const head = await storage.read(key, {
        start: 0,
        end: Math.min(stored.size, HEAD_BYTES) - 1,
      });
      const detected = detectFileKind(head);
      const size = checkUploadedFile({
        format,
        framing,
        declared,
        detected: detected as ArtworkKind | null,
        size: stored.size,
        dimensions:
          detected === "PNG"
            ? pngInfo(head)
            : detected === "SVG"
              ? svgSize(head)
              : detected === "PDF"
                ? pdfPageSize(head)
                : null,
      });
      return { key, kind: declared, size: stored.size, ...size, framing };
    } catch (error) {
      if (error instanceof CurationError) await storage.delete(key);
      throw error;
    }
  }
}
