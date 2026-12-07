import { assertBasisPoints, type BasisPoints } from "@/shared/money";
import { PricingError } from "./errors";

/** Faixa do desconto progressivo: a partir de `minQuantity` adesivos no carrinho. */
export interface QuantityTier {
  minQuantity: number;
  percentBps: BasisPoints;
}

/** Teto do desconto por quantidade: 90%. */
export const MAX_TIER_BPS = 9_000;

export function assertTier(tier: QuantityTier): void {
  if (!Number.isInteger(tier.minQuantity) || tier.minQuantity < 2) {
    throw new PricingError("A faixa começa em pelo menos 2 adesivos.");
  }
  if (tier.minQuantity > 10_000) {
    throw new PricingError(
      "A faixa pode começar em no máximo 10.000 adesivos.",
    );
  }
  assertBasisPoints(tier.percentBps);
  if (tier.percentBps < 1 || tier.percentBps > MAX_TIER_BPS) {
    throw new PricingError("O desconto da faixa deve ficar entre 0,01% e 90%.");
  }
}

const byQuantity = (tiers: readonly QuantityTier[]) =>
  [...tiers].sort((a, b) => a.minQuantity - b.minQuantity);

/** Faixa que vale para a quantidade (a de maior mínimo atingido), ou null. */
export function tierFor(
  quantity: number,
  tiers: readonly QuantityTier[],
): QuantityTier | null {
  return (
    byQuantity(tiers)
      .filter((t) => quantity >= t.minQuantity)
      .at(-1) ?? null
  );
}

/** Próxima faixa ainda não atingida, para incentivar ("faltam 3 adesivos para 15%"). */
export function nextTier(
  quantity: number,
  tiers: readonly QuantityTier[],
): (QuantityTier & { missing: number }) | null {
  const current = tierFor(quantity, tiers);
  const next = byQuantity(tiers).find(
    (t) =>
      t.minQuantity > quantity && t.percentBps > (current?.percentBps ?? 0),
  );
  return next ? { ...next, missing: next.minQuantity - quantity } : null;
}
