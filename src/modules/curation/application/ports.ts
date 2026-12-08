import type { EntityManager } from "typeorm";
import type { Artwork, ArtworkFile, StatusChange } from "../domain/artwork";

export interface Submission extends ArtworkFile {
  number: number;
  licenseVersion: string;
  authorshipDeclaredAt: Date;
  submittedAt: Date;
}

/** Arte na lista "Minhas artes": com o último comentário da curadoria. */
export interface ArtworkSummary {
  id: string;
  title: string;
  format: Artwork["format"];
  status: Artwork["status"];
  submissions: number;
  submittedAt: Date | null;
  updatedAt: Date;
  lastComment: string | null;
}

/** Arte na fila da curadoria (/adm/curadoria). */
export interface ReviewQueueRow {
  id: string;
  artistId: string;
  title: string;
  format: Artwork["format"];
  status: Artwork["status"];
  submissions: number;
  submittedAt: Date | null;
}

export interface ArtworkRepository {
  insert(
    manager: EntityManager,
    artwork: Omit<Artwork, "id" | "createdAt" | "updatedAt" | "version">,
  ): Promise<string>;
  /** `lock`: trava a linha (FOR UPDATE) até o fim da transação. */
  find(
    manager: EntityManager,
    id: string,
    options?: { lock?: boolean },
  ): Promise<Artwork | null>;
  /** Grava se a versão ainda é `artwork.version`; false = conflito. */
  update(manager: EntityManager, artwork: Artwork): Promise<boolean>;
  addSubmission(
    manager: EntityManager,
    artworkId: string,
    submission: Submission,
  ): Promise<void>;
  findSubmissionByKey(
    manager: EntityManager,
    fileKey: string,
  ): Promise<{ artworkId: string; artistId: string } | null>;
  submissions(manager: EntityManager, artworkId: string): Promise<Submission[]>;
  appendHistory(
    manager: EntityManager,
    artworkId: string,
    changes: StatusChange[],
  ): Promise<void>;
  history(manager: EntityManager, artworkId: string): Promise<StatusChange[]>;
  listByArtist(
    manager: EntityManager,
    artistId: string,
  ): Promise<ArtworkSummary[]>;
  /** Mais antigas primeiro (quem enviou antes é revisado antes). */
  listByStatus(
    manager: EntityManager,
    statuses: readonly Artwork["status"][],
    limit: number,
  ): Promise<ReviewQueueRow[]>;
  countByStatus(
    manager: EntityManager,
  ): Promise<Partial<Record<Artwork["status"], number>>>;
}

/** Porta para a auditoria (API pública do módulo audit). */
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

/** Nome e e-mail das contas (API pública do identity). */
export type UserContacts = (
  userIds: string[],
) => Promise<Map<string, { name: string; email: string }>>;

/** Tamanhos e materiais vendidos (API pública do catalog). */
export interface VariantOptions {
  isSize(value: string): boolean;
  isMaterial(value: string): boolean;
}
