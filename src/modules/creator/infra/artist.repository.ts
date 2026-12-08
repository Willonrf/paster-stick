import type { EntityManager } from "typeorm";
import type { ArtistRepository, StoredArtist } from "../application/ports";
import { ArtistProfileSchema, type ArtistProfileRow } from "./creator.schema";

/** Linha sem as datas de controle. */
function toArtist(row: ArtistProfileRow): StoredArtist {
  const artist: Partial<ArtistProfileRow> = { ...row };
  delete artist.createdAt;
  delete artist.updatedAt;
  return artist as StoredArtist;
}

export const typeormArtistRepository: ArtistRepository = {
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

  async updatePublic(manager: EntityManager, id, fields) {
    await manager.getRepository(ArtistProfileSchema).update({ id }, fields);
  },
};
