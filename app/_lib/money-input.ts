/** Valor em reais digitado ("12,90", "1500") → centavos; null se inválido. */
export function parseReais(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d{1,7}([.,]\d{1,2})?$/.test(value)) return null;
  const [reais, centavos = ""] = value.replace(",", ".").split(".");
  return Number(reais) * 100 + Number(centavos.padEnd(2, "0"));
}

/** Percentual digitado ("10", "12,5") → basis points; null se inválido. */
export function parsePercent(raw: string): number | null {
  const value = raw.trim();
  if (!/^\d{1,3}([.,]\d{1,2})?$/.test(value)) return null;
  const [whole, fraction = ""] = value.replace(",", ".").split(".");
  return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
}

/** Centavos → texto para campo de formulário ("12,90"). */
export const reaisField = (cents: number) =>
  (cents / 100).toFixed(2).replace(".", ",");
