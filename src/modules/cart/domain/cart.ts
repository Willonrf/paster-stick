/** Erro de regra do carrinho; a mensagem (pt-BR) pode ir para a interface. */
export class CartError extends Error {
  name = "CartError";
}

export interface CartLine {
  sku: string;
  quantity: number;
}

export const MAX_LINE_QUANTITY = 999;
export const MAX_LINES = 50;

function assertQuantity(quantity: number): void {
  if (!Number.isInteger(quantity) || quantity < 0) {
    throw new CartError("Quantidade inválida.");
  }
  if (quantity > MAX_LINE_QUANTITY) {
    throw new CartError(
      `O máximo é ${MAX_LINE_QUANTITY} unidades por item. Para mais, fale com a gente.`,
    );
  }
}

/** Soma `quantity` ao item (ou o cria). */
export function addLine(
  lines: readonly CartLine[],
  sku: string,
  quantity: number,
): CartLine[] {
  if (quantity < 1) throw new CartError("Quantidade inválida.");
  const current = lines.find((l) => l.sku === sku)?.quantity ?? 0;
  return setLineQuantity(lines, sku, current + quantity);
}

/** Define a quantidade do item; 0 remove. */
export function setLineQuantity(
  lines: readonly CartLine[],
  sku: string,
  quantity: number,
): CartLine[] {
  assertQuantity(quantity);
  const exists = lines.some((l) => l.sku === sku);
  if (quantity === 0) return lines.filter((l) => l.sku !== sku);
  if (!exists && lines.length >= MAX_LINES) {
    throw new CartError(`O carrinho aceita até ${MAX_LINES} itens diferentes.`);
  }
  return exists
    ? lines.map((l) => (l.sku === sku ? { sku, quantity } : l))
    : [...lines, { sku, quantity }];
}

/**
 * Junta o carrinho anônimo ao da conta (login): soma as quantidades sem passar
 * do máximo por item e descarta o excedente de itens diferentes.
 */
export function mergeLines(
  account: readonly CartLine[],
  anonymous: readonly CartLine[],
): CartLine[] {
  const merged = account.map((l) => ({ ...l }));
  for (const line of anonymous) {
    const existing = merged.find((l) => l.sku === line.sku);
    if (existing) {
      existing.quantity = Math.min(
        MAX_LINE_QUANTITY,
        existing.quantity + line.quantity,
      );
    } else if (merged.length < MAX_LINES) {
      merged.push({ ...line });
    }
  }
  return merged;
}

export const totalQuantity = (lines: readonly CartLine[]) =>
  lines.reduce((sum, l) => sum + l.quantity, 0);
