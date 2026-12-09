import type { EntityManager } from "typeorm";
import type { ArtistProfile, PublicArtist } from "../domain/profile";

/** Perfil como gravado: documento e chave Pix cifrados. */
export interface StoredArtist extends ArtistProfile {
  documentEnc: string;
  pixKeyEnc: string;
}

export type PayoutFields = Pick<
  StoredArtist,
  | "documentKind"
  | "documentEnc"
  | "pixKeyType"
  | "pixKeyEnc"
  | "termsVersion"
  | "termsAcceptedAt"
>;

export type PublicFields = Pick<
  ArtistProfile,
  "displayName" | "bio" | "avatarUrl" | "socialLinks"
>;

export interface ArtistRepository {
  /** Perfil da conta; `lock` trava a linha (FOR UPDATE) para alterar. */
  findByUser(
    manager: EntityManager,
    userId: string,
    lock?: boolean,
  ): Promise<StoredArtist | null>;
  slugTaken(manager: EntityManager, slug: string): Promise<boolean>;
  /** Perfis públicos ATIVOS, pelas contas ou pelo slug. */
  listPublic(
    manager: EntityManager,
    by: { userIds: readonly string[] } | { slug: string },
  ): Promise<PublicArtist[]>;
  /** Comissão (basis points) de cada conta com perfil de artista. */
  commissions(
    manager: EntityManager,
    userIds: readonly string[],
  ): Promise<Map<string, number>>;
  /** Todos os perfis (ativos e suspensos), por nome: lista do /adm. */
  listAll(manager: EntityManager): Promise<ArtistProfile[]>;
  updateCommission(
    manager: EntityManager,
    id: string,
    commissionBps: number,
  ): Promise<void>;
  /** false: a conta (ou o slug) já tem perfil (envio repetido). */
  insert(manager: EntityManager, artist: StoredArtist): Promise<boolean>;
  updatePayout(
    manager: EntityManager,
    id: string,
    fields: PayoutFields,
  ): Promise<void>;
  updatePublic(
    manager: EntityManager,
    id: string,
    fields: PublicFields,
  ): Promise<void>;
}

/** Cifra de coluna (implementada em src/shared/crypto.ts). */
export interface FieldCipher {
  encrypt(plain: string, context: string): string;
  decrypt(token: string, context: string): string;
}

export type RecordAuditLog = (
  manager: EntityManager,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  },
) => Promise<void>;
