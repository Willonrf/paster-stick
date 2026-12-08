import { EntitySchema } from "typeorm";
import type { CouponKind } from "../domain/coupon";

export interface TierRow {
  id: string;
  minQuantity: number;
  percentBps: number;
}

export interface CouponRow {
  id: string;
  code: string;
  kind: CouponKind;
  value: number;
  startsAt: Date | null;
  endsAt: Date | null;
  maxUses: number | null;
  maxUsesPerCustomer: number | null;
  minSubtotalCents: number | null;
  combinable: boolean;
  active: boolean;
  createdAt: Date;
}

export interface CouponRedemptionRow {
  id: string;
  couponId: string;
  customerId: string;
  orderId: string;
  redeemedAt: Date;
  releasedAt: Date | null;
}

export const QuantityTierSchema = new EntitySchema<TierRow>({
  name: "QuantityDiscountTier",
  tableName: "quantity_discount_tiers",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    minQuantity: { type: "integer", name: "min_quantity", unique: true },
    percentBps: { type: "integer", name: "percent_bps" },
  },
  checks: [
    { name: "CHK_tiers_min_quantity", expression: `"min_quantity" >= 2` },
    {
      name: "CHK_tiers_percent",
      expression: `"percent_bps" BETWEEN 1 AND 9000`,
    },
  ],
});

export const CouponSchema = new EntitySchema<CouponRow>({
  name: "Coupon",
  tableName: "coupons",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    code: { type: "text", unique: true },
    kind: { type: "text" },
    value: { type: "integer" },
    startsAt: { type: "timestamptz", name: "starts_at", nullable: true },
    endsAt: { type: "timestamptz", name: "ends_at", nullable: true },
    maxUses: { type: "integer", name: "max_uses", nullable: true },
    maxUsesPerCustomer: {
      type: "integer",
      name: "max_uses_per_customer",
      nullable: true,
    },
    minSubtotalCents: {
      type: "integer",
      name: "min_subtotal_cents",
      nullable: true,
    },
    combinable: { type: "boolean", default: false },
    active: { type: "boolean", default: true },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
  },
  checks: [
    {
      name: "CHK_coupons_kind",
      expression: `"kind" IN ('PERCENTUAL', 'FIXO')`,
    },
    { name: "CHK_coupons_value", expression: `"value" > 0` },
  ],
});

/** Uso de cupom, gravado quando o pedido é pago (Sprint 4, evento pedido.pago). */
export const CouponRedemptionSchema = new EntitySchema<CouponRedemptionRow>({
  name: "CouponRedemption",
  tableName: "coupon_redemptions",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    couponId: { type: "uuid", name: "coupon_id" },
    customerId: { type: "text", name: "customer_id" },
    orderId: { type: "uuid", name: "order_id", unique: true },
    redeemedAt: { type: "timestamptz", name: "redeemed_at", createDate: true },
    // Pedido cancelado: o uso deixa de contar nos limites (a linha fica)
    releasedAt: { type: "timestamptz", name: "released_at", nullable: true },
  },
  relations: {
    coupon: {
      type: "many-to-one",
      target: "Coupon",
      joinColumn: { name: "coupon_id" },
      onDelete: "RESTRICT",
    },
  } as never,
  indices: [
    {
      name: "IDX_coupon_redemptions_customer",
      columns: ["couponId", "customerId"],
    },
  ],
});

export const pricingSchemas = [
  QuantityTierSchema,
  CouponSchema,
  CouponRedemptionSchema,
];
