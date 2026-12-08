import { canSubmitArtwork, getMyArtistProfile } from "@/modules/creator";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus } from "@/shared/events";
import { storageFromEnv } from "@/shared/storage";
import type { StickerFormat } from "@/shared/sticker-format";
import {
  makeArtworks,
  type ResubmitArtworkInput,
  type SubmitArtworkInput,
} from "./application/artworks";
import { makeArtworkUploads, type ArtworkUpload } from "./application/uploads";
import { typeormArtworkRepository } from "./infra/artwork.repository";

export { CurationError } from "./domain/errors";
export {
  ARTWORK_KINDS,
  ARTWORK_MAX_BYTES,
  type ArtworkKind,
} from "./domain/artwork-file";
export {
  ARTWORK_STATUSES,
  ARTWORK_STATUS_LABELS,
  type ArtworkStatus,
} from "./domain/artwork";
export {
  ARTWORK_LICENSE,
  ARTWORK_LICENSE_VERSION,
  HUMAN_AUTHORSHIP_DECLARATION,
} from "./domain/license";
export { curationSchemas } from "./infra/curation.schema";
export {
  ARTE_ENVIADA,
  ARTE_STATUS_ALTERADO,
  type ArteEnviadaV1,
  type ArteStatusAlteradoV1,
} from "./events";
export type { ArtworkUpload, ResubmitArtworkInput, SubmitArtworkInput };
export type { MyArtwork } from "./application/artworks";
export type { ArtworkSummary } from "./application/ports";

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
export const inspectArtworkUpload = (
  actor: CurrentUser,
  key: string,
  format: StickerFormat,
) => uploads.inspect(actor, key, format);

const artworks = makeArtworks({
  repository: typeormArtworkRepository,
  events: outboxEventBus,
  storage: () => storageFromEnv(),
  inspect: (actor, key, format) => uploads.inspect(actor, key, format),
  // Embrulhada: os módulos se carregam em ciclo (registro de entidades)
  artistName: async (actor) =>
    (await getMyArtistProfile(actor))?.displayName ?? actor.name,
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Primeiro envio da arte para a curadoria, com licença e autoria declaradas. */
export const submitArtwork = (actor: CurrentUser, input: SubmitArtworkInput) =>
  artworks.submit(actor, input);

/** Reenvio após ajustes pedidos pela curadoria. */
export const resubmitArtwork = (
  actor: CurrentUser,
  input: ResubmitArtworkInput,
) => artworks.resubmit(actor, input);

/** "Minhas artes" do artista logado. */
export const listMyArtworks = (actor: CurrentUser) => artworks.listMine(actor);

/** Detalhe de uma arte própria (a de outra pessoa é "não encontrada"). */
export const getMyArtwork = (actor: CurrentUser, id: string) =>
  artworks.getMine(actor, id);
