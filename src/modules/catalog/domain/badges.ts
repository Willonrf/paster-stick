export type Badge = "NOVO" | "MAIS_VENDIDO";

export const BADGE_LABELS: Record<Badge, string> = {
  NOVO: "Novo",
  MAIS_VENDIDO: "Mais Vendido",
};

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Selos calculados, nunca marcados à mão: "Novo" se publicado há menos de
 * `newDays` dias; "Mais Vendido" se está no top de vendas dos últimos 30 dias.
 */
export function badgesFor(
  product: { id: string; publishedAt: Date | null },
  context: { now: Date; newDays: number; bestSellerIds: ReadonlySet<string> },
): Badge[] {
  const badges: Badge[] = [];
  if (
    product.publishedAt &&
    context.now.getTime() - product.publishedAt.getTime() <
      context.newDays * DAY_MS
  ) {
    badges.push("NOVO");
  }
  if (context.bestSellerIds.has(product.id)) badges.push("MAIS_VENDIDO");
  return badges;
}

/** Início da janela do ranking de "Mais Vendido". */
export const bestSellerWindowStart = (now: Date) =>
  new Date(now.getTime() - 30 * DAY_MS);
