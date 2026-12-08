import { canSubmitArtwork } from "@/modules/creator";
import type { CurrentUser } from "@/modules/identity";
import { storageFromEnv } from "@/shared/storage";
import { makeArtworkUploads, type ArtworkUpload } from "./application/uploads";

export { CurationError } from "./domain/errors";
export {
  ARTWORK_KINDS,
  ARTWORK_MAX_BYTES,
  MIN_LONG_SIDE_PX,
  type ArtworkKind,
} from "./domain/artwork-file";
export type { ArtworkUpload };

const uploads = makeArtworkUploads({
  storage: () => storageFromEnv(),
  canSubmit: (actor) => canSubmitArtwork(actor),
});

/** URL assinada para o upload direto da arte (PNG, PDF ou SVG, até 50 MB). */
export const requestArtworkUpload = (
  actor: CurrentUser,
  input: { contentType: string; size: number },
) => uploads.request(actor, input);

/** Confere a arte enviada pelo conteúdo; recusada, é apagada do storage. */
export const inspectArtworkUpload = (actor: CurrentUser, key: string) =>
  uploads.inspect(actor, key);
