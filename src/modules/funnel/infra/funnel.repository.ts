import type { FunnelRepository } from "../application/funnel";
import type { FunnelStep } from "../domain/funnel";

export const typeormFunnelRepository: FunnelRepository = {
  async increment(manager, day, step) {
    // Upsert atômico: visitas simultâneas não se perdem
    await manager.query(
      `INSERT INTO funnel_daily (day, step, count) VALUES ($1, $2, 1)
       ON CONFLICT (day, step) DO UPDATE SET count = funnel_daily.count + 1`,
      [day, step],
    );
  },

  async totals(manager, firstDay) {
    const rows: { step: FunnelStep; total: number }[] = await manager.query(
      `SELECT step, sum(count)::int AS total FROM funnel_daily
       WHERE day >= $1 GROUP BY step`,
      [firstDay],
    );
    return Object.fromEntries(rows.map((r) => [r.step, r.total]));
  },
};
