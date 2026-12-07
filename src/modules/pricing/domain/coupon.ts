import { assertBasisPoints, assertCents, type Cents } from "@/shared/money";
import { PricingError } from "./errors";

export type CouponKind = "PERCENTUAL" | "FIXO";

export interface Coupon {
  id: string;
  code: string;
  kind: CouponKind;
  /** Basis points (PERCENTUAL) ou centavos (FIXO). */
  value: number;
  startsAt: Date | null;
  endsAt: Date | null;
  maxUses: number | null;
  maxUsesPerCustomer: number | null;
  minSubtotalCents: Cents | null;
  /** Acumula com o desconto progressivo? Se não, vale o maior dos dois. */
  combinable: boolean;
  active: boolean;
}

export type CouponInput = Omit<Coupon, "id" | "active">;

/** Código digitado → forma canônica (maiúsculas, sem espaços). */
export const normalizeCouponCode = (code: string) =>
  code.trim().toUpperCase().replace(/\s+/g, "");

const CODE = /^[A-Z0-9-]{3,30}$/;

export function assertCouponInput(input: CouponInput): void {
  if (!CODE.test(input.code)) {
    throw new PricingError(
      "O código deve ter de 3 a 30 caracteres: letras, números ou hífen.",
    );
  }
  if (input.kind === "PERCENTUAL") {
    assertBasisPoints(input.value);
    if (input.value < 1 || input.value > 10_000) {
      throw new PricingError("O percentual deve ficar entre 0,01% e 100%.");
    }
  } else {
    assertCents(input.value);
    if (input.value < 1) {
      throw new PricingError("O valor fixo deve ser maior que zero.");
    }
  }
  for (const [value, label] of [
    [input.maxUses, "O limite total de usos"],
    [input.maxUsesPerCustomer, "O limite de usos por cliente"],
  ] as const) {
    if (value !== null && (!Number.isInteger(value) || value < 1)) {
      throw new PricingError(`${label} deve ser um número inteiro positivo.`);
    }
  }
  if (input.minSubtotalCents !== null) assertCents(input.minSubtotalCents);
  if (input.startsAt && input.endsAt && input.startsAt >= input.endsAt) {
    throw new PricingError("O fim da validade deve ser depois do início.");
  }
}

export interface CouponUsage {
  total: number;
  /** null quando o cliente ainda não entrou na conta (checado de novo no checkout). */
  byCustomer: number | null;
}

/** Motivo (pt-BR) de o cupom não valer agora, ou null se vale. */
export function couponRejection(
  coupon: Coupon,
  context: { now: Date; subtotalCents: Cents; usage: CouponUsage },
): string | null {
  if (!coupon.active) return "Este cupom não está mais ativo.";
  if (coupon.startsAt && context.now < coupon.startsAt) {
    return "Este cupom ainda não começou a valer.";
  }
  if (coupon.endsAt && context.now >= coupon.endsAt) {
    return "Este cupom expirou.";
  }
  if (coupon.maxUses !== null && context.usage.total >= coupon.maxUses) {
    return "Este cupom atingiu o limite de usos.";
  }
  if (
    coupon.maxUsesPerCustomer !== null &&
    context.usage.byCustomer !== null &&
    context.usage.byCustomer >= coupon.maxUsesPerCustomer
  ) {
    return "Você já usou este cupom o máximo de vezes permitido.";
  }
  if (
    coupon.minSubtotalCents !== null &&
    context.subtotalCents < coupon.minSubtotalCents
  ) {
    return "O carrinho ainda não atingiu o valor mínimo deste cupom.";
  }
  return null;
}

/** Desconto do cupom sobre `base`, nunca maior que a própria base. */
export function couponAmount(coupon: Coupon, base: Cents): Cents {
  if (base <= 0) return 0;
  const raw =
    coupon.kind === "PERCENTUAL"
      ? Math.round((base * coupon.value) / 10_000)
      : coupon.value;
  return Math.min(raw, base);
}
