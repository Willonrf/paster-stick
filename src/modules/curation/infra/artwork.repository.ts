import type { Artwork, StatusChange } from "../domain/artwork";
import type {
  ArtworkRepository,
  ArtworkSummary,
  ReviewQueueRow,
  Submission,
} from "../application/ports";
import {
  ArtworkHistorySchema,
  ArtworkSchema,
  ArtworkSubmissionSchema,
  type ArtworkRow,
  type ArtworkSubmissionRow,
} from "./curation.schema";

const toArtwork = (row: ArtworkRow): Artwork => ({ ...row });

const toSubmission = (row: ArtworkSubmissionRow): Submission => ({
  number: row.number,
  key: row.fileKey,
  kind: row.fileKind,
  size: row.fileSize,
  width: row.width,
  height: row.height,
  framing: row.framing,
  printKey: row.printKey,
  showcaseKey: row.showcaseKey,
  cutKey: row.cutKey,
  licenseVersion: row.licenseVersion,
  authorshipDeclaredAt: row.authorshipDeclaredAt,
  submittedAt: row.submittedAt,
});

export const typeormArtworkRepository: ArtworkRepository = {
  async insert(manager, artwork) {
    const { identifiers } = await manager.insert(ArtworkSchema, {
      ...artwork,
    });
    return identifiers[0].id as string;
  },

  async find(manager, id, options) {
    const query = manager
      .createQueryBuilder(ArtworkSchema, "a")
      .where("a.id = :id", { id });
    if (options?.lock) query.setLock("pessimistic_write");
    const row = await query.getOne();
    return row ? toArtwork(row) : null;
  },

  async update(manager, artwork) {
    const result = await manager
      .createQueryBuilder()
      .update(ArtworkSchema)
      .set({
        title: artwork.title,
        description: artwork.description,
        status: artwork.status,
        submissions: artwork.submissions,
        submittedAt: artwork.submittedAt,
        approval: artwork.approval,
        version: () => "version + 1",
      })
      .where("id = :id AND version = :version", {
        id: artwork.id,
        version: artwork.version,
      })
      .execute();
    return result.affected === 1;
  },

  async addSubmission(manager, artworkId, s) {
    await manager.insert(ArtworkSubmissionSchema, {
      artworkId,
      number: s.number,
      fileKey: s.key,
      fileKind: s.kind,
      fileSize: s.size,
      width: s.width,
      height: s.height,
      framing: s.framing,
      licenseVersion: s.licenseVersion,
      authorshipDeclaredAt: s.authorshipDeclaredAt,
      submittedAt: s.submittedAt,
    });
  },

  async findSubmissionByKey(manager, fileKey) {
    const [row]: { artwork_id: string; artist_id: string | null }[] =
      await manager.query(
        `SELECT s.artwork_id, a.artist_id FROM artwork_submissions s
         JOIN artworks a ON a.id = s.artwork_id WHERE s.file_key = $1`,
        [fileKey],
      );
    return row ? { artworkId: row.artwork_id, artistId: row.artist_id } : null;
  },

  async submissions(manager, artworkId) {
    const rows = await manager.find(ArtworkSubmissionSchema, {
      where: { artworkId },
      order: { number: "ASC" },
    });
    return rows.map(toSubmission);
  },

  async findSubmission(manager, artworkId, number) {
    const row = await manager.findOne(ArtworkSubmissionSchema, {
      where: { artworkId, number },
    });
    return row ? { id: row.id, submission: toSubmission(row) } : null;
  },

  async setDerivatives(manager, submissionId, files) {
    await manager.update(ArtworkSubmissionSchema, submissionId, {
      printKey: files.printKey,
      showcaseKey: files.showcaseKey,
      cutKey: files.cutKey,
      derivedAt: files.at,
    });
  },

  async pendingDerivatives(manager) {
    const rows: { artwork_id: string; number: number }[] = await manager.query(
      `SELECT s.artwork_id, s.number FROM artwork_submissions s
       JOIN artworks a ON a.id = s.artwork_id AND a.submissions = s.number
       WHERE s.derived_at IS NULL ORDER BY s.submitted_at`,
    );
    return rows.map((r) => ({ artworkId: r.artwork_id, number: r.number }));
  },

  async appendHistory(manager, artworkId, changes) {
    if (changes.length === 0) return;
    await manager.insert(
      ArtworkHistorySchema,
      changes.map((c) => ({
        artworkId,
        fromStatus: c.from,
        toStatus: c.to,
        actorId: c.actorId,
        comment: c.comment,
        reason: c.reason ?? null,
        at: c.at,
      })),
    );
  },

  async history(manager, artworkId) {
    const rows = await manager.find(ArtworkHistorySchema, {
      where: { artworkId },
      order: { at: "ASC", id: "ASC" },
    });
    return rows.map((r): StatusChange => ({
      from: r.fromStatus,
      to: r.toStatus,
      actorId: r.actorId,
      comment: r.comment,
      reason: r.reason,
      at: r.at,
    }));
  },

  async listByStatus(manager, statuses, limit): Promise<ReviewQueueRow[]> {
    const rows = await manager
      .createQueryBuilder(ArtworkSchema, "a")
      .where("a.status IN (:...statuses)", { statuses })
      // Arte da casa (sem artista) não passa pela curadoria
      .andWhere("a.artistId IS NOT NULL")
      .orderBy("a.submittedAt", "ASC", "NULLS LAST")
      .addOrderBy("a.createdAt", "ASC")
      .limit(limit)
      .getMany();
    return rows.map((r) => ({
      id: r.id,
      artistId: r.artistId!,
      title: r.title,
      format: r.format,
      status: r.status,
      submissions: r.submissions,
      submittedAt: r.submittedAt,
    }));
  },

  async countByStatus(manager) {
    const rows: { status: Artwork["status"]; total: number }[] =
      await manager.query(
        `SELECT status, COUNT(*)::int AS total FROM artworks
          WHERE artist_id IS NOT NULL GROUP BY status`,
      );
    return Object.fromEntries(rows.map((r) => [r.status, r.total]));
  },

  async listByArtist(manager, artistId): Promise<ArtworkSummary[]> {
    const rows: {
      id: string;
      title: string;
      format: Artwork["format"];
      status: Artwork["status"];
      submissions: number;
      submitted_at: Date | null;
      updated_at: Date;
      last_comment: string | null;
    }[] = await manager.query(
      `SELECT a.id, a.title, a.format, a.status, a.submissions,
         a.submitted_at, a.updated_at,
         (SELECT h.comment FROM artwork_status_history h
          WHERE h.artwork_id = a.id AND h.comment IS NOT NULL
          ORDER BY h.at DESC LIMIT 1) AS last_comment
       FROM artworks a WHERE a.artist_id = $1
       ORDER BY a.created_at DESC`,
      [artistId],
    );
    return rows.map((r) => ({
      id: r.id,
      title: r.title,
      format: r.format,
      status: r.status,
      submissions: r.submissions,
      submittedAt: r.submitted_at,
      updatedAt: r.updated_at,
      lastComment: r.last_comment,
    }));
  },
};
