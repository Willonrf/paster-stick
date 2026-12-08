import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { fieldCipherFromEnv } from "@/shared/crypto";
import { getDataSource } from "@/shared/db/data-source";
import { makeCreator, type OnboardInput } from "./application/creator";
import type { PublicProfileInput } from "./domain/profile";
import { typeormArtistRepository } from "./infra/artist.repository";

export { creatorSchemas } from "./infra/creator.schema";
export { CreatorError } from "./domain/errors";
export {
  PIX_KEY_TYPES,
  PIX_KEY_TYPE_LABELS,
  isPixKeyType,
  type PixKeyType,
} from "./domain/payout";
export { PARTNERSHIP_TERMS, PARTNERSHIP_TERMS_VERSION } from "./domain/terms";
export type { ArtistProfile, PublicProfileInput } from "./domain/profile";
export type { MyArtistProfile, OnboardInput } from "./application/creator";

const creator = makeCreator({
  repository: typeormArtistRepository,
  // Lida só ao cifrar: páginas sem dados sensíveis não dependem da chave
  cipher: () => fieldCipherFromEnv(),
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Perfil do artista logado (repasse mascarado); null = cadastro pendente. */
export const getMyArtistProfile = (actor: CurrentUser) => creator.mine(actor);

/** Cadastro feito, termo atual e perfil ativo: pode enviar artes. */
export const canSubmitArtwork = (actor: CurrentUser) =>
  creator.canSubmit(actor);

/** Cadastro do artista ou troca dos dados de repasse, com aceite do termo. */
export const completeArtistOnboarding = (
  actor: CurrentUser,
  input: OnboardInput,
) => creator.onboard(actor, input);

/** Nome, bio, foto e redes do perfil público. */
export const updateArtistProfile = (
  actor: CurrentUser,
  input: PublicProfileInput,
) => creator.updateProfile(actor, input);
