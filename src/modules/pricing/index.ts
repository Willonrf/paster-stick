import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import type { Cents } from "@/shared/money";
import { makePricingAdmin } from "./application/admin";
import { makePricingQuotes } from "./application/quote";
import {
  makeRedeemCouponHandler,
  makeReleaseCouponHandler,
} from "./application/redeem-coupon.handler";
import type { EventHandler } from "@/shared/events";
import type { CouponInput } from "./domain/coupon";
import type { PriceLine } from "./domain/price";
import type { QuantityTier } from "./domain/quantity-discount";
import { typeormPricingRepository } from "./infra/pricing.repository";

export { pricingSchemas } from "./infra/pricing.schema";
export { PricingError } from "./domain/errors";
export {
  normalizeCouponCode,
  type Coupon,
  type CouponInput,
  type CouponKind,
} from "./domain/coupon";
export type { PriceBreakdown, PriceLine } from "./domain/price";
export type { QuantityTier } from "./domain/quantity-discount";
export type { CouponStatus, PriceQuote } from "./application/quote";

const admin = makePricingAdmin({
  repository: typeormPricingRepository,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
});
const quotes = makePricingQuotes({ repository: typeormPricingRepository });

const read = async () => (await getDataSource()).manager;
const write = async <T>(
  run: (manager: Awaited<ReturnType<typeof read>>) => Promise<T>,
) => (await getDataSource()).transaction(run);

/** Preço dos itens (progressivo + cupom + frete), calculado só no servidor. */
export const quotePrice = async (input: {
  lines: readonly PriceLine[];
  couponCode?: string | null;
  customerId?: string | null;
  shippingCents?: Cents;
}) => quotes.quote(await read(), input);

export const listQuantityTiers = async () => quotes.tiers(await read());

// ---------- /adm (ADMIN com 2FA, auditado) ----------

export const listCouponsForAdmin = async (actor: CurrentUser) =>
  quotes.adminCoupons(await read(), actor);

export const addQuantityTier = (actor: CurrentUser, tier: QuantityTier) =>
  write((manager) => admin.addTier(manager, actor, tier));

export const removeQuantityTier = (actor: CurrentUser, minQuantity: number) =>
  write((manager) => admin.removeTier(manager, actor, minQuantity));

export const createCoupon = (actor: CurrentUser, input: CouponInput) =>
  write((manager) => admin.createCoupon(manager, actor, input));

export const setCouponActive = (
  actor: CurrentUser,
  id: string,
  active: boolean,
) => write((manager) => admin.setCouponActive(manager, actor, id, active));

/** Handlers de eventos do módulo, registrados no worker. */
export const pricingHandlers = (): EventHandler[] => [
  makeRedeemCouponHandler({
    repository: typeormPricingRepository,
  }) as EventHandler,
  makeReleaseCouponHandler({
    repository: typeormPricingRepository,
  }) as EventHandler,
];
