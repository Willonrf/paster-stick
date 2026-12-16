import { createHash, timingSafeEqual } from "node:crypto";

/** Tamanho mínimo do token (ex.: `openssl rand -base64 32` dá 44). */
export const MIN_TOKEN_LENGTH = 32;

const digest = (value: string) => createHash("sha256").update(value).digest();

/**
 * Confere `Authorization: Bearer <token>` em tempo constante. Sem token
 * configurado (ou curto demais), nada passa: o endpoint fica desligado.
 */
export function hasBearerToken(
  header: string | undefined,
  token: string | undefined,
): boolean {
  if (!token || token.length < MIN_TOKEN_LENGTH || !header) return false;
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) return false;
  // Compara os hashes: tamanho igual sempre, sem vazar o tamanho do token
  return timingSafeEqual(digest(match[1]), digest(token));
}
