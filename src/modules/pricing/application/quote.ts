import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { Cents } from "@/shared/money";
import { couponRejection, normalizeCouponCode } from "../domain/coupon";
import {
  priceItems,
  type PriceBreakdown,
  type PriceLine,
} from "../domain/price";
import { nextTier, type QuantityTier } from "../domain/quantity-discount";
import type { PricingRepository } from "./ports";

export type CouponStatus =
  | { code: string; applied: true }
  | { code: string; applied: false; reason: string };

export interface PriceQuote {
  price: PriceBreakdown;
  /** Situação do cupom informado (null se nenhum). */
  coupon: CouponStatus | null;
  /** Próxima faixa do progressivo ainda não atingida. */
  nextTier: (QuantityTier & { missing: number }) | null;
}

export function makePricingQuotes(deps: {
  repository: PricingRepository;
  now?: () => Date;
}) {
  const { repository } = deps;
  const clock = deps.now ?? (() => new Date());

  return {
    /** Preço dos itens com desconto progressivo e cupom, só no servidor. */
    async quote(
      manager: EntityManager,
      input: {
        lines: readonly PriceLine[];
        couponCode?: string | null;
        /** Cliente logado (limite de uso por cliente), ou null. */
        customerId?: string | null;
        shippingCents?: Cents;
      },
    ): Promise<PriceQuote> {
      const tiers = await repository.listTiers(manager);
      let status: CouponStatus | null = null;
      let price = priceItems(input.lines, {
        tiers,
        coupon: null,
        shippingCents: input.shippingCents,
      });

      const code = input.couponCode
        ? normalizeCouponCode(input.couponCode)
        : "";
      if (code) {
        const coupon = await repository.findCouponByCode(manager, code);
        const reason = coupon
          ? couponRejection(coupon, {
              now: clock(),
              subtotalCents: price.subtotalCents,
              usage: await repository.couponUsage(
                manager,
                coupon.id,
                input.customerId ?? null,
              ),
            })
          : "Cupom não encontrado.";
        if (coupon && !reason) {
          price = priceItems(input.lines, {
            tiers,
            coupon,
            shippingCents: input.shippingCents,
          });
          status = price.couponOutweighed
            ? {
                code,
                applied: false,
                reason:
                  "Este cupom não acumula com o desconto por quantidade, que já é maior.",
              }
            : { code, applied: true };
        } else {
          status = { code, applied: false, reason: reason! };
        }
      }
      return {
        price,
        coupon: status,
        nextTier: nextTier(price.quantity, tiers),
      };
    },

    tiers: (manager: EntityManager) => repository.listTiers(manager),

    adminCoupons(manager: EntityManager, actor: CurrentUser) {
      authorize(actor, ["ADMIN"]);
      return repository.listCoupons(manager);
    },
  };
}
