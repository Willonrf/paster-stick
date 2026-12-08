import type { EntityManager } from "typeorm";
import type { Coupon, CouponInput, CouponUsage } from "../domain/coupon";
import type { QuantityTier } from "../domain/quantity-discount";

export interface PricingRepository {
  listTiers(manager: EntityManager): Promise<QuantityTier[]>;
  insertTier(manager: EntityManager, tier: QuantityTier): Promise<void>;
  /** Remove a faixa; false se não existia. */
  deleteTier(manager: EntityManager, minQuantity: number): Promise<boolean>;
  findCouponByCode(
    manager: EntityManager,
    code: string,
  ): Promise<Coupon | null>;
  listCoupons(manager: EntityManager): Promise<(Coupon & { uses: number })[]>;
  insertCoupon(manager: EntityManager, input: CouponInput): Promise<Coupon>;
  setCouponActive(
    manager: EntityManager,
    id: string,
    active: boolean,
  ): Promise<Coupon | null>;
  /** Grava o uso do cupom no pedido; false se o pedido já tinha registro. */
  insertRedemption(
    manager: EntityManager,
    redemption: { couponId: string; customerId: string; orderId: string },
  ): Promise<boolean>;
  /** Pedido cancelado: o uso não conta mais (cria a linha já liberada se faltar). */
  releaseRedemption(
    manager: EntityManager,
    redemption: { couponId: string; customerId: string; orderId: string },
    at: Date,
  ): Promise<void>;
  couponUsage(
    manager: EntityManager,
    couponId: string,
    customerId: string | null,
  ): Promise<CouponUsage>;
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
