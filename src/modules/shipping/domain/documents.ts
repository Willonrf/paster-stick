/** Só os dígitos. */
export const digits = (value: string) => value.replace(/\D/g, "");

const repeated = (d: string) => /^(\d)\1+$/.test(d);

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

/** CNPJ com os dois dígitos verificadores (pesos 5…2, 9…2). */
export function isValidCnpj(value: string): boolean {
  const d = digits(value);
  if (d.length !== 14 || repeated(d)) return false;
  for (const size of [12, 13]) {
    let sum = 0;
    let weight = size - 7;
    for (let i = 0; i < size; i++) {
      sum += Number(d[i]) * weight;
      weight = weight === 2 ? 9 : weight - 1;
    }
    const rest = sum % 11;
    const check = rest < 2 ? 0 : 11 - rest;
    if (check !== Number(d[size])) return false;
  }
  return true;
}
