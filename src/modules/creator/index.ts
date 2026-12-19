import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { fieldCipherFromEnv } from "@/shared/crypto";
import { reencryptColumn } from "@/shared/crypto-rotation";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus } from "@/shared/events";
import {
  context as secretContext,
  makeCreator,
  type OnboardInput,
} from "./application/creator";
import {
  DEFAULT_COMMISSION_BPS,
  type PublicProfileInput,
} from "./domain/profile";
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
export type {
  ArtistProfile,
  PublicArtist,
  PublicProfileInput,
} from "./domain/profile";
export {
  ARTISTA_DADOS_REPASSE_ALTERADOS,
  type ArtistaDadosRepasseAlteradosV1,
} from "./events";
export type {
  AdminArtistView,
  MyArtistProfile,
  OnboardInput,
} from "./application/creator";

const creator = makeCreator({
  repository: typeormArtistRepository,
  // Lida só ao cifrar: páginas sem dados sensíveis não dependem da chave
  cipher: () => fieldCipherFromEnv(),
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  events: outboxEventBus,
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/**
 * Comissão de cada artista (N2), gravada no item do pedido na venda. Sem
 * perfil (não deveria acontecer: só envia arte quem tem), vale o padrão.
 */
export async function getArtistCommissions(userIds: readonly string[]) {
  const manager = (await getDataSource()).manager;
  const found = await typeormArtistRepository.commissions(manager, userIds);
  return new Map(
    userIds.map((id) => [id, found.get(id) ?? DEFAULT_COMMISSION_BPS]),
  );
}

// ---------- Artistas Parceiros (loja, público) ----------

/** Perfis públicos dos artistas ATIVOS destas contas, por nome. */
export async function getPublicArtists(userIds: readonly string[]) {
  const manager = (await getDataSource()).manager;
  return typeormArtistRepository.listPublic(manager, { userIds });
}

/** Perfil público pelo slug (artista ATIVO), ou null. */
export async function getPublicArtistBySlug(slug: string) {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const manager = (await getDataSource()).manager;
  const [artist] = await typeormArtistRepository.listPublic(manager, { slug });
  return artist ?? null;
}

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

// ---------- Administração (/adm/artistas, só ADMIN) ----------

/** Todos os artistas (ativos e suspensos), por nome. */
export const listArtistsForAdmin = (actor: CurrentUser) =>
  creator.listForAdmin(actor);

/** Artista da conta para o /adm; `revealPixKey` mostra a chave (auditado). */
export const getArtistForAdmin = (
  actor: CurrentUser,
  userId: string,
  revealPixKey = false,
) => creator.adminView(actor, userId, revealPixKey);

/** Comissão das próximas vendas do artista (N2), em basis points. */
export const setArtistCommission = (
  actor: CurrentUser,
  userId: string,
  commissionBps: number,
) => creator.setCommission(actor, userId, commissionBps);

/**
 * Troca da DATA_ENCRYPTION_KEY: recifra o documento e a chave Pix dos artistas
 * com a chave atual (npm run crypto:reencrypt; roteiro em docs/operacao.md).
 */
export async function reencryptArtistSecrets(options: { dryRun: boolean }) {
  const dataSource = await getDataSource();
  const cipher = fieldCipherFromEnv();
  return Promise.all(
    (["document", "pix_key"] as const).map((column) =>
      reencryptColumn(
        dataSource,
        cipher,
        {
          table: "artist_profiles",
          column: `${column}_enc`,
          context: (id) => secretContext(id, column),
        },
        options,
      ),
    ),
  );
}
