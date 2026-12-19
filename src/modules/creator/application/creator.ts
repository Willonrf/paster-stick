import { randomUUID } from "node:crypto";
import type { EntityManager } from "typeorm";
import {
  authorize,
  requireRecentLogin,
  type CurrentUser,
} from "@/modules/identity";
import type { EventBus } from "@/shared/events";
import { slugify, uniqueSlug } from "@/shared/slug";
import { CreatorError } from "../domain/errors";
import {
  ARTISTA_DADOS_REPASSE_ALTERADOS,
  type ArtistaDadosRepasseAlteradosV1,
} from "../events";
import {
  maskDocument,
  maskPixKey,
  parseDocument,
  parsePixKey,
  type PixKeyType,
} from "../domain/payout";
import {
  DEFAULT_COMMISSION_BPS,
  hasCurrentTerms,
  parseCommissionBps,
  parseDisplayName,
  parsePublicProfile,
  type ArtistProfile,
  type PublicProfileInput,
} from "../domain/profile";
import { PARTNERSHIP_TERMS_VERSION } from "../domain/terms";
import type {
  ArtistRepository,
  FieldCipher,
  RecordAuditLog,
  StoredArtist,
} from "./ports";

/** Perfil para o próprio artista: dados de repasse só mascarados. */
export interface MyArtistProfile extends ArtistProfile {
  maskedDocument: string;
  maskedPixKey: string;
  termsCurrent: boolean;
}

/**
 * Artista para a administração: dados de repasse mascarados; a chave Pix
 * completa só quando pedida (para fazer o Pix), e a consulta é auditada.
 */
export interface AdminArtistView extends MyArtistProfile {
  pixKey: string | null;
}

export interface OnboardInput {
  /** Só no primeiro cadastro; depois muda no perfil. */
  displayName?: string;
  document: string;
  pixKeyType: PixKeyType;
  pixKey: string;
  acceptTerms: boolean;
}

/** O AAD amarra o cifrado à linha e à coluna (src/shared/crypto.ts). */
export const context = (id: string, column: "document" | "pix_key") =>
  `artist_profiles:${id}:${column}`;

export function makeCreator(deps: {
  repository: ArtistRepository;
  cipher: () => FieldCipher;
  recordAuditLog: RecordAuditLog;
  events: EventBus;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const { repository, recordAuditLog, read, write } = deps;
  const now = deps.now ?? (() => new Date());

  const masked = (artist: StoredArtist) => {
    const cipher = deps.cipher();
    return {
      document: maskDocument({
        kind: artist.documentKind,
        value: cipher.decrypt(
          artist.documentEnc,
          context(artist.id, "document"),
        ),
      }),
      pixKey: maskPixKey({
        type: artist.pixKeyType,
        value: cipher.decrypt(artist.pixKeyEnc, context(artist.id, "pix_key")),
      }),
    };
  };

  const view = (artist: StoredArtist): MyArtistProfile => {
    const { document, pixKey } = masked(artist);
    const profile: Partial<StoredArtist> = { ...artist };
    delete profile.documentEnc;
    delete profile.pixKeyEnc;
    return {
      ...(profile as ArtistProfile),
      maskedDocument: document,
      maskedPixKey: pixKey,
      termsCurrent: hasCurrentTerms(artist),
    };
  };

  return {
    /**
     * Pode enviar artes? Cadastro feito, termo na versão atual e perfil
     * ativo. Não decifra nada (uso de outros módulos).
     */
    async canSubmit(actor: CurrentUser): Promise<boolean> {
      authorize(actor, "creatorzone");
      const artist = await repository.findByUser(await read(), actor.id);
      return (
        artist !== null && artist.status === "ATIVO" && hasCurrentTerms(artist)
      );
    },

    /** Perfil do artista logado; null = ainda não fez o cadastro. */
    async mine(actor: CurrentUser): Promise<MyArtistProfile | null> {
      authorize(actor, "creatorzone");
      const artist = await repository.findByUser(await read(), actor.id);
      return artist ? view(artist) : null;
    },

    /**
     * Cadastro (primeira vez) ou troca dos dados de repasse, sempre com o
     * aceite do termo na versão atual. Documento e chave Pix vão cifrados.
     */
    async onboard(actor: CurrentUser, input: OnboardInput) {
      authorize(actor, "creatorzone");
      if (!input.acceptTerms) {
        throw new CreatorError("Leia e aceite o termo de parceria.");
      }
      const document = parseDocument(input.document);
      const pixKey = parsePixKey(input.pixKeyType, input.pixKey);
      const cipher = deps.cipher();
      const at = now();

      return write(async (manager) => {
        const existing = await repository.findByUser(manager, actor.id, true);
        const id = existing?.id ?? randomUUID();
        const payout = {
          documentKind: document.kind,
          documentEnc: cipher.encrypt(document.value, context(id, "document")),
          pixKeyType: pixKey.type,
          pixKeyEnc: cipher.encrypt(pixKey.value, context(id, "pix_key")),
          termsVersion: PARTNERSHIP_TERMS_VERSION,
          termsAcceptedAt: at,
        };
        // Na auditoria, só o que o artista vê: nunca o valor completo
        const after = {
          document: maskDocument(document),
          pixKeyType: pixKey.type,
          pixKey: maskPixKey(pixKey),
          termsVersion: PARTNERSHIP_TERMS_VERSION,
        };

        if (existing) {
          // Trocar a chave Pix muda o destino dos repasses: sessão roubada
          // não pode fazer isso sem a senha (e o 2FA, se houver)
          requireRecentLogin(actor, at);
          const before = masked(existing);
          await repository.updatePayout(manager, id, payout);
          await recordAuditLog(manager, {
            actorId: actor.id,
            action: "creator.dados_repasse_alterados",
            entityType: "artist_profile",
            entityId: id,
            before: {
              document: before.document,
              pixKeyType: existing.pixKeyType,
              pixKey: before.pixKey,
              termsVersion: existing.termsVersion,
            },
            after,
          });
          // Aviso ao artista (AS3): o destino do dinheiro mudou
          const payload: ArtistaDadosRepasseAlteradosV1 = {
            artistId: id,
            userId: actor.id,
            name: actor.name,
            email: actor.email,
            pixKeyType: pixKey.type,
            pixKey: after.pixKey,
          };
          await deps.events.publish(manager, [
            {
              type: ARTISTA_DADOS_REPASSE_ALTERADOS,
              version: 1,
              aggregateId: id,
              payload,
            },
          ]);
          return view({ ...existing, ...payout });
        }

        const displayName = parseDisplayName(input.displayName ?? "");
        const slug = await uniqueSlug(slugify(displayName) || "artista", (s) =>
          repository.slugTaken(manager, s),
        );
        const artist: StoredArtist = {
          id,
          userId: actor.id,
          slug,
          displayName,
          bio: null,
          avatarUrl: null,
          socialLinks: {},
          commissionBps: DEFAULT_COMMISSION_BPS,
          status: "ATIVO",
          ...payout,
        };
        if (!(await repository.insert(manager, artist))) {
          throw new CreatorError(
            "Seu cadastro já foi enviado. Recarregue a página.",
          );
        }
        await recordAuditLog(manager, {
          actorId: actor.id,
          action: "creator.cadastro_concluido",
          entityType: "artist_profile",
          entityId: id,
          after: { slug, displayName, ...after },
        });
        return view(artist);
      });
    },

    /** Todos os artistas (ativos e suspensos), por nome. Só ADMIN. */
    async listForAdmin(actor: CurrentUser) {
      authorize(actor, ["ADMIN"]);
      return repository.listAll(await read());
    },

    /**
     * Artista da conta `userId` para o /adm; null se não existe. Com
     * `revealPixKey`, devolve a chave completa e grava a consulta.
     */
    async adminView(
      actor: CurrentUser,
      userId: string,
      revealPixKey = false,
    ): Promise<AdminArtistView | null> {
      authorize(actor, ["ADMIN"]);
      if (revealPixKey) requireRecentLogin(actor);
      if (!revealPixKey) {
        const artist = await repository.findByUser(await read(), userId);
        return artist ? { ...view(artist), pixKey: null } : null;
      }
      return write(async (manager) => {
        const artist = await repository.findByUser(manager, userId);
        if (!artist) return null;
        const pixKey = deps
          .cipher()
          .decrypt(artist.pixKeyEnc, context(artist.id, "pix_key"));
        await recordAuditLog(manager, {
          actorId: actor.id,
          action: "creator.chave_pix_consultada",
          entityType: "artist_profile",
          entityId: artist.id,
        });
        return { ...view(artist), pixKey };
      });
    },

    /** Comissão das próximas vendas (N2); as já feitas não mudam. Só ADMIN. */
    async setCommission(
      actor: CurrentUser,
      userId: string,
      commissionBps: number,
    ) {
      authorize(actor, ["ADMIN"]);
      requireRecentLogin(actor, now());
      const bps = parseCommissionBps(commissionBps);
      await write(async (manager) => {
        const artist = await repository.findByUser(manager, userId, true);
        if (!artist) throw new CreatorError("Artista não encontrado.");
        if (artist.commissionBps === bps) return;
        await repository.updateCommission(manager, artist.id, bps);
        await recordAuditLog(manager, {
          actorId: actor.id,
          action: "creator.comissao_alterada",
          entityType: "artist_profile",
          entityId: artist.id,
          before: { commissionBps: artist.commissionBps },
          after: { commissionBps: bps },
        });
      });
    },

    /** Dados públicos (nome, bio, foto, redes); exige o cadastro feito. */
    async updateProfile(actor: CurrentUser, input: PublicProfileInput) {
      authorize(actor, "creatorzone");
      const fields = parsePublicProfile(input);
      return write(async (manager) => {
        const artist = await repository.findByUser(manager, actor.id, true);
        if (!artist) {
          throw new CreatorError(
            "Complete o cadastro antes de editar o perfil.",
          );
        }
        await repository.updatePublic(manager, artist.id, fields);
        return { ...artist, ...fields };
      });
    },
  };
}
