/** Valor monetário em centavos (inteiro). Nunca use float para dinheiro. */
export type Cents = number;

/** Percentual em basis points: 10000 = 100%, 2000 = 20%. */
export type BasisPoints = number;

const BRL = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

export function assertCents(value: number): Cents {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`Valor em centavos inválido: ${value}`);
  }
  return value;
}

export function assertBasisPoints(value: number): BasisPoints {
  if (!Number.isInteger(value) || value < 0 || value > 10_000) {
    throw new RangeError(`Percentual em basis points inválido: ${value}`);
  }
  return value;
}

/** Aplica um percentual a um valor, arredondando para o centavo mais próximo. */
export function percentOf(amount: Cents, bps: BasisPoints): Cents {
  assertCents(amount);
  assertBasisPoints(bps);
  return Math.round((amount * bps) / 10_000);
}

/**
 * Distribui `total` proporcionalmente aos pesos, sem perder centavos
 * (método do maior resto). Usado para ratear descontos entre itens.
 */
export function allocate(total: Cents, weights: readonly number[]): Cents[] {
  assertCents(total);
  if (weights.length === 0) throw new RangeError("Informe ao menos um peso");
  if (weights.some((w) => !Number.isSafeInteger(w) || w < 0)) {
    throw new RangeError("Pesos devem ser inteiros não negativos");
  }
  const weightSum = weights.reduce((a, b) => a + b, 0);
  if (weightSum === 0) throw new RangeError("A soma dos pesos deve ser > 0");

  const sign = total < 0 ? -1 : 1;
  const abs = Math.abs(total);
  const shares = weights.map((w) => Math.floor((abs * w) / weightSum));
  let remainder = abs - shares.reduce((a, b) => a + b, 0);

  const byRemainder = weights
    .map((w, i) => ({ i, rest: (abs * w) % weightSum }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of byRemainder) {
    if (remainder === 0) break;
    shares[i] += 1;
    remainder -= 1;
  }
  return shares.map((s) => s * sign);
}

export function formatBRL(amount: Cents): string {
  return BRL.format(assertCents(amount) / 100);
}

/** Basis points em percentual pt-BR: 1250 → "12,5%". */
export function formatPercent(bps: BasisPoints): string {
  return `${(bps / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}
