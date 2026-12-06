import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import {
  assertCouponInput,
  normalizeCouponCode,
  type CouponInput,
} from "../domain/coupon";
import { PricingError } from "../domain/errors";
import { assertTier, type QuantityTier } from "../domain/quantity-discount";
import type { PricingRepository, RecordAuditLog } from "./ports";

/** Casos de uso do /adm para descontos e cupons: só ADMIN (com 2FA), auditados. */
export function makePricingAdmin({
  repository,
  recordAuditLog,
}: {
  repository: PricingRepository;
  recordAuditLog: RecordAuditLog;
}) {
  return {
    async addTier(
      manager: EntityManager,
      actor: CurrentUser,
      tier: QuantityTier,
    ) {
      authorize(actor, ["ADMIN"]);
      assertTier(tier);
      const tiers = await repository.listTiers(manager);
      if (tiers.some((t) => t.minQuantity === tier.minQuantity)) {
        throw new PricingError(
          `Já existe uma faixa a partir de ${tier.minQuantity} adesivos.`,
        );
      }
      await repository.insertTier(manager, tier);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "pricing.faixa_criada",
        entityType: "quantity_discount_tier",
        entityId: String(tier.minQuantity),
        after: { ...tier },
      });
    },

    async removeTier(
      manager: EntityManager,
      actor: CurrentUser,
      minQuantity: number,
    ) {
      authorize(actor, ["ADMIN"]);
      const before = (await repository.listTiers(manager)).find(
        (t) => t.minQuantity === minQuantity,
      );
      if (!before || !(await repository.deleteTier(manager, minQuantity))) {
        throw new PricingError("Faixa não encontrada.");
      }
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "pricing.faixa_removida",
        entityType: "quantity_discount_tier",
        entityId: String(minQuantity),
        before: { ...before },
      });
    },

    async createCoupon(
      manager: EntityManager,
      actor: CurrentUser,
      raw: CouponInput,
    ) {
      authorize(actor, ["ADMIN"]);
      const input = { ...raw, code: normalizeCouponCode(raw.code) };
      assertCouponInput(input);
      if (await repository.findCouponByCode(manager, input.code)) {
        throw new PricingError(`O cupom ${input.code} já existe.`);
      }
      const coupon = await repository.insertCoupon(manager, input);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "pricing.cupom_criado",
        entityType: "coupon",
        entityId: coupon.id,
        after: { ...input },
      });
      return coupon;
    },

    async setCouponActive(
      manager: EntityManager,
      actor: CurrentUser,
      id: string,
      active: boolean,
    ) {
      authorize(actor, ["ADMIN"]);
      const coupon = await repository.setCouponActive(manager, id, active);
      if (!coupon) throw new PricingError("Cupom não encontrado.");
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: active ? "pricing.cupom_ativado" : "pricing.cupom_desativado",
        entityType: "coupon",
        entityId: id,
        before: { active: !active },
        after: { active },
      });
    },
  };
}
