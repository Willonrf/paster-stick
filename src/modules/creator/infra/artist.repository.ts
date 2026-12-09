import type { EntityManager } from "typeorm";
import type { ArtistRepository, StoredArtist } from "../application/ports";
import type { ArtistProfile } from "../domain/profile";
import { ArtistProfileSchema, type ArtistProfileRow } from "./creator.schema";

/** Linha sem as datas de controle. */
function toArtist(row: ArtistProfileRow): StoredArtist {
  const artist: Partial<ArtistProfileRow> = { ...row };
  delete artist.createdAt;
  delete artist.updatedAt;
  return artist as StoredArtist;
}

export const typeormArtistRepository: ArtistRepository = {
  async listPublic(manager, by) {
    const query = manager
      .getRepository(ArtistProfileSchema)
      .createQueryBuilder("a")
      .select([
        "a.userId",
        "a.slug",
        "a.displayName",
        "a.bio",
        "a.avatarUrl",
        "a.socialLinks",
      ])
      .where("a.status = 'ATIVO'")
      .orderBy("a.displayName", "ASC");
    if ("slug" in by) {
      query.andWhere("a.slug = :slug", { slug: by.slug });
    } else {
      if (by.userIds.length === 0) return [];
      query.andWhere("a.userId IN (:...ids)", { ids: by.userIds });
    }
    const rows = await query.getMany();
    return rows.map((r) => ({
      userId: r.userId,
      slug: r.slug,
      displayName: r.displayName,
      bio: r.bio,
      avatarUrl: r.avatarUrl,
      socialLinks: r.socialLinks,
    }));
  },

  async commissions(manager, userIds) {
    if (userIds.length === 0) return new Map();
    const rows: { user_id: string; commission_bps: number }[] =
      await manager.query(
        `SELECT user_id, commission_bps FROM artist_profiles WHERE user_id = ANY($1)`,
        [userIds],
      );
    return new Map(rows.map((r) => [r.user_id, r.commission_bps]));
  },

  async findByUser(manager, userId, lock = false) {
    const query = manager
      .getRepository(ArtistProfileSchema)
      .createQueryBuilder("a")
      .where("a.userId = :userId", { userId });
    if (lock) query.setLock("pessimistic_write");
    const row = await query.getOne();
    return row ? toArtist(row) : null;
  },

  async slugTaken(manager, slug) {
    return manager.getRepository(ArtistProfileSchema).existsBy({ slug });
  },

  async insert(manager, artist) {
    const result = await manager
      .createQueryBuilder()
      .insert()
      .into(ArtistProfileSchema)
      // Cópia: o TypeORM escreve as colunas geradas de volta no objeto
      .values({ ...artist })
      .orIgnore()
      .returning(["id"])
      .execute();
    return result.raw.length === 1;
  },

  async updatePayout(manager: EntityManager, id, fields) {
    await manager.getRepository(ArtistProfileSchema).update({ id }, fields);
  },

  async listAll(manager) {
    const rows = await manager
      .getRepository(ArtistProfileSchema)
      .find({ order: { displayName: "ASC" } });
    return rows.map((row) => {
      const artist: Partial<StoredArtist> = toArtist(row);
      delete artist.documentEnc;
      delete artist.pixKeyEnc;
      return artist as ArtistProfile;
    });
  },

  async updateCommission(manager: EntityManager, id, commissionBps) {
    await manager
      .getRepository(ArtistProfileSchema)
      .update({ id }, { commissionBps });
  },

  async updatePublic(manager: EntityManager, id, fields) {
    await manager.getRepository(ArtistProfileSchema).update({ id }, fields);
  },
};
