/** CEP em 8 dígitos ("01310100"), ou null se inválido. Aceita "01310-100". */
export function normalizePostalCode(raw: string): string | null {
  const digits = raw.trim().replace(/[\s.-]/g, "");
  return /^\d{8}$/.test(digits) && digits !== "00000000" ? digits : null;
}

/** "01310100" → "01310-100". */
export const formatPostalCode = (cep: string) =>
  `${cep.slice(0, 5)}-${cep.slice(5)}`;
