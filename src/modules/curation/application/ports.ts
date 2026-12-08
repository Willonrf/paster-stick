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
}
