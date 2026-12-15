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

/** 529.982.247-25 */
export function formatCpf(cpf: string): string {
  const d = digits(cpf);
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
}

/** CPF só com o final visível: •••.•••.247-25. */
export function maskCpf(cpf: string): string {
  const d = digits(cpf);
  return `•••.•••.${d.slice(6, 9)}-${d.slice(9)}`;
}

/**
 * Telefone brasileiro: DDD (11 a 99) e número fixo (8 dígitos, começa em 2
 * a 5) ou celular (9 dígitos, começa em 9). Aceita o +55 na frente.
 * Devolve só os dígitos (10 ou 11), ou null.
 */
export function normalizePhone(value: string): string | null {
  let d = digits(value);
  if ((d.length === 12 || d.length === 13) && d.startsWith("55")) {
    d = d.slice(2);
  }
  if (!/^[1-9][1-9]/.test(d)) return null;
  if (d.length === 11 && d[2] === "9") return d;
  if (d.length === 10 && /[2-5]/.test(d[2])) return d;
  return null;
}

/** (11) 91234-5678 ou (11) 3123-4567. */
export function formatPhone(phone: string): string {
  const d = digits(phone);
  const local = d.slice(2);
  return `(${d.slice(0, 2)}) ${local.slice(0, -4)}-${local.slice(-4)}`;
}

/** Telefone só com o final visível: (11) •••••-5678. */
export function maskPhone(phone: string): string {
  const d = digits(phone);
  return `(${d.slice(0, 2)}) ${"•".repeat(d.length - 6)}-${d.slice(-4)}`;
}
