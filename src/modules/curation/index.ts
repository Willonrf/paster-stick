import type { Framing } from "@/shared/framing";
import { recordAuditLog } from "@/modules/audit";
import { isMaterial, isSize } from "@/modules/catalog";
import { canSubmitArtwork, getMyArtistProfile } from "@/modules/creator";
import { getUserNames, type CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { storageFromEnv } from "@/shared/storage";
import type { StickerFormat } from "@/shared/sticker-format";
import {
  makeArtworks,
  type ResubmitArtworkInput,
  type SubmitArtworkInput,
} from "./application/artworks";
import { makeArtworkDerivatives } from "./application/derivatives";
import { makeCurationHandlers } from "./application/handlers";
import {
  REVIEW_QUEUES,
  makeReview,
  type ReviewQueue,
} from "./application/review";
import { makeHouseArt, type HouseArtInput } from "./application/house-art";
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
export type { ArtworkForReview, QueueItem } from "./application/review";
export { REVIEW_QUEUES, type ReviewQueue };
export {
  REJECTION_REASONS,
  REVIEW_CHECKLIST,
  isRejectionReason,
  type ApprovedVariant,
  type RejectionReason,
} from "./domain/review";
export { ARTE_APROVADA, type ArteAprovadaV1 } from "./events";
export type { HouseArtFiles, HouseArtInput } from "./application/house-art";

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
  framing: Framing | null = null,
) => uploads.inspect(actor, key, format, framing);

const artworks = makeArtworks({
  repository: typeormArtworkRepository,
  events: outboxEventBus,
  storage: () => storageFromEnv(),
  inspect: (actor, key, format, framing) =>
    uploads.inspect(actor, key, format, framing),
  // Embrulhada: os módulos se carregam em ciclo (registro de entidades)
  artistName: async (actor) =>
    (await getMyArtistProfile(actor))?.displayName ?? actor.name,
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

const houseArt = makeHouseArt({
  repository: typeormArtworkRepository,
  events: outboxEventBus,
  storage: () => storageFromEnv(),
  inspect: (actor, key, format, framing) =>
    uploads.inspectHouse(actor, key, format, framing),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** URL assinada para o ADMIN subir a arte de um produto da casa. */
export const requestHouseArtUpload = (
  actor: CurrentUser,
  input: { contentType: string; size: number },
) => uploads.requestHouse(actor, input);

/**
 * Arte da casa (produto sem artista): mesma conferência e mesmo editor das
 * artes de artista, já aprovada; o worker gera os derivados. Devolve a arte.
 */
export const submitHouseArt = (actor: CurrentUser, input: HouseArtInput) =>
  houseArt.submit(actor, input);

/** Prévia e arquivos da arte da casa (tela do produto no /adm/catalogo). */
export const getHouseArtFiles = (actor: CurrentUser, artworkId: string) =>
  houseArt.files(actor, artworkId);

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

const review = makeReview({
  repository: typeormArtworkRepository,
  events: outboxEventBus,
  // Embrulhadas: os módulos se carregam em ciclo (registro de entidades)
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  contacts: (ids) => getUserNames(ids),
  variantOptions: {
    isSize: (value) => isSize(value),
    isMaterial: (value) => isMaterial(value),
  },
  storage: () => storageFromEnv(),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

// ---------- /adm/curadoria (só ADMIN com 2FA, auditado) ----------

/** Fila da curadoria e a contagem de cada fila. */
/** Quantas artes há em cada fila da curadoria (painel do /adm). */
export const countReviewQueues = (actor: CurrentUser) =>
  review.queueTotals(actor);

export const listReviewQueue = (actor: CurrentUser, queue: ReviewQueue) =>
  review.queue(actor, queue);

/** Arte para revisão (qualquer artista), ou null. */
export const getArtworkForReview = (actor: CurrentUser, id: string) =>
  review.get(actor, id);

type Target = { artworkId: string; version: number };

export const startArtworkReview = (actor: CurrentUser, target: Target) =>
  review.startReview(actor, target);

export const approveArtwork = (
  actor: CurrentUser,
  input: Target & {
    checklist: readonly string[];
    variants: readonly { size: string; material: string; priceCents: number }[];
  },
) => review.approve(actor, input);

export const requestArtworkChanges = (
  actor: CurrentUser,
  input: Target & { comment: string },
) => review.requestChanges(actor, input);

export const rejectArtwork = (
  actor: CurrentUser,
  input: Target & { reason: string; comment: string },
) => review.reject(actor, input);

const derivatives = makeArtworkDerivatives({
  repository: typeormArtworkRepository,
  storage: () => storageFromEnv(),
  // sharp só carrega no worker, quando há arte para processar
  renderer: {
    render: async (input) =>
      (await import("./infra/sharp-renderer")).sharpRenderer.render(input),
  },
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Imagem de vitrine (WebP com marca d'água) da arte aprovada, ou null. */
export const getArtworkShowcase = (artworkId: string) =>
  derivatives.showcase(artworkId);

/** Endereço da vitrine da arte (vale depois que o worker gerar a imagem). */
export { showcasePath as artworkShowcasePath } from "./domain/derivatives";

/** Endereço público da vitrine da arte, se já foi gerada. */
export const artworkShowcaseUrl = (artworkId: string) =>
  derivatives.showcaseUrl(artworkId);

/** Arquivos de impressão das artes aprovadas (lotes da produção). */
export const getArtworkPrintFiles = (artworkIds: readonly string[]) =>
  derivatives.printFiles(artworkIds);

/** Gera os derivados das artes enviadas antes do editor (script). */
export const deriveMissingArtworkFiles = (log?: (message: string) => void) =>
  derivatives.backfill(log);

/**
 * Handlers do worker: a arte acompanha a publicação do produto e cada envio
 * ganha o arquivo de impressão e a imagem de vitrine.
 */
export const curationHandlers = (): EventHandler[] => [
  ...(makeCurationHandlers({
    repository: typeormArtworkRepository,
    events: outboxEventBus,
    contacts: (ids) => getUserNames(ids),
  }) as EventHandler[]),
  ...(derivatives.handlers() as EventHandler[]),
];
