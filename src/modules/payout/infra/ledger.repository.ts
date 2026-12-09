import type { EntityManager } from "typeorm";
import type { LedgerRepository } from "../application/ports";
import { EMPTY_BALANCE, type Balance } from "../domain/ledger";
import {
  CommissionHoldSchema,
  LedgerEntrySchema,
  PayoutSchema,
} from "./payout.schema";

interface BalanceRow {
  artist_id: string;
  pending: string;
  available: string;
  paid: string;
}

const BALANCE_SQL = `
  SELECT artist_id,
         COALESCE(SUM(pending_cents), 0) AS pending,
         COALESCE(SUM(available_cents), 0) AS available,
         COALESCE(-SUM(available_cents) FILTER (WHERE type = 'REPASSE'), 0) AS paid
    FROM ledger_entries`;

const toBalance = (row: BalanceRow): Balance => ({
  pendingCents: Number(row.pending),
  availableCents: Number(row.available),
  paidCents: Number(row.paid),
});

/** Trava consultiva da transação (namespaces separados: pedido e artista). */
const advisoryLock = (manager: EntityManager, scope: string, id: string) =>
  manager.query(`SELECT pg_advisory_xact_lock(hashtextextended($1, 0))`, [
    `payout:${scope}:${id}`,
  ]);

export const typeormLedgerRepository: LedgerRepository = {
  async insertEntries(manager, entries) {
    if (entries.length === 0) return 0;
    const result = await manager
      .createQueryBuilder()
      .insert()
      .into(LedgerEntrySchema)
      .values(entries.map((entry) => ({ ...entry })))
      .orIgnore()
      .returning(["id"])
      .execute();
    return result.raw.length;
  },

  async orderEntries(manager, orderId) {
    return manager.getRepository(LedgerEntrySchema).find({
      where: { orderId },
      order: { createdAt: "ASC" },
    });
  },

  async lockOrder(manager, orderId) {
    await advisoryLock(manager, "pedido", orderId);
  },

  async lockArtist(manager, artistId) {
    await advisoryLock(manager, "artista", artistId);
  },

  async balance(manager, artistId) {
    const [row]: BalanceRow[] = await manager.query(
      `${BALANCE_SQL} WHERE artist_id = $1 GROUP BY artist_id`,
      [artistId],
    );
    return row ? toBalance(row) : { ...EMPTY_BALANCE };
  },

  async balances(manager) {
    const rows: BalanceRow[] = await manager.query(
      `${BALANCE_SQL} GROUP BY artist_id`,
    );
    return new Map(rows.map((row) => [row.artist_id, toBalance(row)]));
  },

  async entries(manager, artistId, limit) {
    return manager.getRepository(LedgerEntrySchema).find({
      where: { artistId },
      order: { createdAt: "DESC", id: "DESC" },
      take: limit,
    });
  },

  async salesByProduct(manager, artistId) {
    const rows: {
      product_id: string;
      product_name: string;
      units: string;
      commission: string;
    }[] = await manager.query(
      `SELECT c.product_id,
              (array_agg(c.product_name ORDER BY c.created_at DESC))[1] AS product_name,
              SUM(c.quantity) AS units,
              SUM(c.pending_cents) AS commission
         FROM ledger_entries c
        WHERE c.artist_id = $1 AND c.type = 'CREDITO_PENDENTE'
          AND c.product_id IS NOT NULL
          AND NOT EXISTS (
            SELECT 1 FROM ledger_entries e
             WHERE e.order_id = c.order_id AND e.item_position = c.item_position
               AND e.type = 'ESTORNO')
        GROUP BY c.product_id
        ORDER BY units DESC, product_name`,
      [artistId],
    );
    return rows.map((row) => ({
      productId: row.product_id,
      productName: row.product_name,
      units: Number(row.units),
      commissionCents: Number(row.commission),
    }));
  },

  async insertPayout(manager, payout) {
    await manager
      .createQueryBuilder()
      .insert()
      .into(PayoutSchema)
      .values({ ...payout })
      .execute();
  },

  async payouts(manager, artistId) {
    return manager.getRepository(PayoutSchema).find({
      where: { artistId },
      order: { paidOn: "DESC", createdAt: "DESC" },
    });
  },

  async createHold(manager, orderId) {
    await manager
      .createQueryBuilder()
      .insert()
      .into(CommissionHoldSchema)
      .values({ orderId })
      .orIgnore()
      .execute();
  },

  async scheduleRelease(manager, orderId, releaseAt) {
    await manager
      .createQueryBuilder()
      .update(CommissionHoldSchema)
      .set({ releaseAt })
      .where("order_id = :orderId AND release_at IS NULL", { orderId })
      .execute();
  },

  async dueHolds(manager, now, limit) {
    const rows = await manager
      .getRepository(CommissionHoldSchema)
      .createQueryBuilder("h")
      .select("h.orderId")
      .where("h.releasedAt IS NULL AND h.releaseAt <= :now", { now })
      .orderBy("h.releaseAt", "ASC")
      .limit(limit)
      .setLock("pessimistic_write")
      .setOnLocked("skip_locked")
      .getMany();
    return rows.map((row) => row.orderId);
  },

  async markReleased(manager, orderId, at) {
    await manager
      .createQueryBuilder()
      .update(CommissionHoldSchema)
      .set({ releasedAt: at })
      .where("order_id = :orderId", { orderId })
      .execute();
  },
};
