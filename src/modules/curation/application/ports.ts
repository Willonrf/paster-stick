import type { EntityManager } from "typeorm";
import type { Framing } from "@/shared/framing";
import type { StickerFormat } from "@/shared/sticker-format";
import type { Artwork, ArtworkFile, StatusChange } from "../domain/artwork";

export interface Submission extends ArtworkFile {
  number: number;
  /** Arquivo de impressão gerado no worker (PDF: o próprio arquivo). */
  printKey: string | null;
  /** Imagem de vitrine com a marca d'água (não há no PDF). */
  showcaseKey: string | null;
  /** Contorno (D1): arquivo de corte em SVG, em mm. */
  cutKey: string | null;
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
  ): Promise<{ artworkId: string; artistId: string | null } | null>;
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
  /** Envio `number` da arte, com o id (base das chaves dos derivados). */
  findSubmission(
    manager: EntityManager,
    artworkId: string,
    number: number,
  ): Promise<{ id: string; submission: Submission } | null>;
  setDerivatives(
    manager: EntityManager,
    submissionId: string,
    files: {
      printKey: string;
      showcaseKey: string | null;
      cutKey: string | null;
      at: Date;
    },
  ): Promise<void>;
  /** Último envio de cada arte ainda sem derivados (artes antigas). */
  pendingDerivatives(
    manager: EntityManager,
  ): Promise<{ artworkId: string; number: number }[]>;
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

/** Gera o arquivo de impressão (PNG) e a imagem de vitrine (WebP) do envio. */
export interface ArtworkRenderer {
  render(input: {
    bytes: Uint8Array;
    kind: "PNG" | "SVG";
    framing: Framing | null;
    format: StickerFormat;
  }): Promise<{
    print: Uint8Array;
    showcase: Uint8Array;
    /** Contorno (D1): arquivo de corte em SVG, em mm, na origem do print. */
    cut?: Uint8Array;
  }>;
}
