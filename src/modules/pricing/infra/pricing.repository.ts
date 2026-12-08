import { IsNull } from "typeorm";
import type { PricingRepository } from "../application/ports";
import type { Coupon } from "../domain/coupon";
import {
  CouponRedemptionSchema,
  CouponSchema,
  QuantityTierSchema,
  type CouponRow,
} from "./pricing.schema";

const toCoupon = (row: CouponRow): Coupon => ({
  id: row.id,
  code: row.code,
  kind: row.kind,
  value: row.value,
  startsAt: row.startsAt,
  endsAt: row.endsAt,
  maxUses: row.maxUses,
  maxUsesPerCustomer: row.maxUsesPerCustomer,
  minSubtotalCents: row.minSubtotalCents,
  combinable: row.combinable,
  active: row.active,
});

export const typeormPricingRepository: PricingRepository = {
  async listTiers(manager) {
    const rows = await manager.find(QuantityTierSchema, {
      order: { minQuantity: "ASC" },
    });
    return rows.map(({ minQuantity, percentBps }) => ({
      minQuantity,
      percentBps,
    }));
  },

  async insertTier(manager, tier) {
    await manager.insert(QuantityTierSchema, tier);
  },

  async deleteTier(manager, minQuantity) {
    const result = await manager.delete(QuantityTierSchema, { minQuantity });
    return (result.affected ?? 0) > 0;
  },

  async findCouponByCode(manager, code) {
    const row = await manager.findOneBy(CouponSchema, { code });
    return row ? toCoupon(row) : null;
  },

  async listCoupons(manager) {
    const coupons = await manager.find(CouponSchema, {
      order: { createdAt: "DESC" },
    });
    const counts: { coupon_id: string; uses: number }[] = await manager.query(
      `SELECT coupon_id, COUNT(*)::int AS uses
       FROM coupon_redemptions GROUP BY coupon_id`,
    );
    const uses = new Map(counts.map((c) => [c.coupon_id, c.uses]));
    return coupons.map((row) => ({
      ...toCoupon(row),
      uses: uses.get(row.id) ?? 0,
    }));
  },

  async insertCoupon(manager, input) {
    const { identifiers } = await manager.insert(CouponSchema, input);
    return { ...input, id: identifiers[0].id as string, active: true };
  },

  async setCouponActive(manager, id, active) {
    const result = await manager.update(CouponSchema, { id }, { active });
    if (!result.affected) return null;
    const row = await manager.findOneByOrFail(CouponSchema, { id });
    return toCoupon(row);
  },

  async insertRedemption(manager, redemption) {
    const result = await manager
      .createQueryBuilder()
      .insert()
      .into(CouponRedemptionSchema)
      .values(redemption)
      .orIgnore()
      .execute();
    return result.raw.length > 0;
  },

  async releaseRedemption(manager, redemption, at) {
    // Upsert: o cancelamento pode ser entregue antes do pedido.pago; a linha
    // nasce liberada e o registro do uso (orIgnore) não a reativa
    await manager
      .createQueryBuilder()
      .insert()
      .into(CouponRedemptionSchema)
      .values({ ...redemption, releasedAt: at })
      .orUpdate(["released_at"], ["order_id"])
      .execute();
  },

  async couponUsage(manager, couponId, customerId) {
    const active = { couponId, releasedAt: IsNull() };
    const total = await manager.countBy(CouponRedemptionSchema, active);
    const byCustomer =
      customerId === null
        ? null
        : await manager.countBy(CouponRedemptionSchema, {
            ...active,
            customerId,
          });
    return { total, byCustomer };
  },
};
