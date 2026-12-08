import { OrderError } from "./errors";

/** NF-e registrada no pedido (N1: faturado = pago + NF-e registrada). */
export interface Invoice {
  /** Número da nota (nNF), sem zeros à esquerda. */
  number: string;
  /** Chave de acesso de 44 dígitos. */
  key: string;
  issuedAt: Date;
}

/** Dígito verificador da chave: módulo 11 com pesos 2…9 da direita para a esquerda. */
export function accessKeyCheckDigit(first43: string): number {
  let sum = 0;
  for (let i = 0; i < first43.length; i++) {
    const weight = 2 + ((first43.length - 1 - i) % 8);
    sum += Number(first43[i]) * weight;
  }
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/**
 * Confere número e chave digitados no /adm: 44 dígitos, modelo 55 (NF-e),
 * dígito verificador e o número da nota igual ao que está na chave.
 */
export function parseInvoice(
  input: { number: string; key: string },
  issuedAt: Date,
): Invoice {
  const key = input.key.replace(/\D/g, "");
  const number = input.number.replace(/\D/g, "").replace(/^0+/, "");
  if (key.length !== 44) {
    throw new OrderError("A chave de acesso tem 44 dígitos.");
  }
  if (key.slice(20, 22) !== "55") {
    throw new OrderError("A chave informada não é de uma NF-e (modelo 55).");
  }
  if (accessKeyCheckDigit(key.slice(0, 43)) !== Number(key[43])) {
    throw new OrderError("Chave de acesso inválida: confira os dígitos.");
  }
  if (!number || number.length > 9) {
    throw new OrderError("Informe o número da nota (até 9 dígitos).");
  }
  if (key.slice(25, 34).replace(/^0+/, "") !== number) {
    throw new OrderError("O número da nota não confere com a chave de acesso.");
  }
  return { number, key, issuedAt };
}

/** Chave em blocos de 4 dígitos, como no DANFE. */
export const formatAccessKey = (key: string) =>
  key.replace(/(\d{4})(?=\d)/g, "$1 ");
