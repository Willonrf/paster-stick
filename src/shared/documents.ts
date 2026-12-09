/** Só os dígitos. */
export const digits = (value: string) => value.replace(/\D/g, "");

/**
 * CNPJ normalizado: maiúsculas, sem pontuação. Desde julho de 2026 a Receita
 * emite CNPJ alfanumérico (12 posições de 0-9/A-Z + 2 dígitos verificadores).
 */
export const normalizeCnpj = (value: string) =>
  value.toUpperCase().replace(/[^0-9A-Z]/g, "");

const repeated = (d: string) => /^(.)\1+$/.test(d);

/** CPF com os dois dígitos verificadores (módulo 11). */
export function isValidCpf(value: string): boolean {
  const d = digits(value);
  if (d.length !== 11 || repeated(d)) return false;
  for (const size of [9, 10]) {
    let sum = 0;
    for (let i = 0; i < size; i++) sum += Number(d[i]) * (size + 1 - i);
    const check = ((sum * 10) % 11) % 10;
    if (check !== Number(d[size])) return false;
  }
  return true;
}

/**
 * CNPJ numérico ou alfanumérico com os dois dígitos verificadores (pesos
 * 5…2, 9…2). Cada caractere vale o código ASCII menos 48 (dígitos valem eles
 * mesmos; "A" vale 17).
 */
export function isValidCnpj(value: string): boolean {
  const d = normalizeCnpj(value);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(d) || repeated(d)) return false;
  for (const size of [12, 13]) {
    let sum = 0;
    let weight = size - 7;
    for (let i = 0; i < size; i++) {
      sum += (d.charCodeAt(i) - 48) * weight;
      weight = weight === 2 ? 9 : weight - 1;
    }
    const rest = sum % 11;
    const check = rest < 2 ? 0 : 11 - rest;
    if (check !== Number(d[size])) return false;
  }
  return true;
}

/** CNPJ com pontuação (00.000.000/0000-00), também o alfanumérico. */
export function formatCnpj(value: string): string {
  const d = normalizeCnpj(value);
  if (d.length !== 14) return value;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}
