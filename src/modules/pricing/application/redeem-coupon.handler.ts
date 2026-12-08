import type { EventHandler } from "@/shared/events";
import { normalizeCouponCode } from "../domain/coupon";
import type { PricingRepository } from "./ports";

/** Payload de `pedido.pago` v1 (publicado pelo módulo ordering). */
interface PedidoPagoV1 {
  orderId: string;
  customerId: string;
  couponCode: string | null;
}

/** Registra o uso do cupom quando o pedido é pago (limites de uso contam daí). */
export function makeRedeemCouponHandler(deps: {
  repository: PricingRepository;
}): EventHandler<PedidoPagoV1> {
  return {
    name: "pricing.registra_uso_cupom",
    eventType: "pedido.pago",
    async handle(event, manager) {
      if (event.version !== 1) {
        throw new Error(`pedido.pago v${event.version} não suportado`);
      }
      const { orderId, customerId, couponCode } = event.payload;
      if (!couponCode) return;
      const coupon = await deps.repository.findCouponByCode(
        manager,
        normalizeCouponCode(couponCode),
      );
      if (!coupon) throw new Error(`Cupom ${couponCode} não existe`);
      // orderId é único: reentrega do evento não conta o uso duas vezes
      await deps.repository.insertRedemption(manager, {
        couponId: coupon.id,
        customerId,
        orderId,
      });
    },
  };
}

/** Payload de `pedido.cancelado` v1 (publicado pelo módulo ordering). */
interface PedidoCanceladoV1 {
  orderId: string;
  customerId: string;
  couponCode: string | null;
}

/** Saga de compensação: pedido cancelado libera o uso do cupom. */
export function makeReleaseCouponHandler(deps: {
  repository: PricingRepository;
  now?: () => Date;
}): EventHandler<PedidoCanceladoV1> {
  return {
    name: "pricing.libera_uso_cupom",
    eventType: "pedido.cancelado",
    async handle(event, manager) {
      if (event.version !== 1) {
        throw new Error(`pedido.cancelado v${event.version} não suportado`);
      }
      const { orderId, customerId, couponCode } = event.payload;
      if (!couponCode) return;
      const coupon = await deps.repository.findCouponByCode(
        manager,
        normalizeCouponCode(couponCode),
      );
      if (!coupon) throw new Error(`Cupom ${couponCode} não existe`);
      await deps.repository.releaseRedemption(
        manager,
        { couponId: coupon.id, customerId, orderId },
        (deps.now ?? (() => new Date()))(),
      );
    },
  };
}
