/**
 * Chaves com segredo ou dado pessoal: saem como "[omitido]" nos logs (pino) e
 * nos eventos do Sentry. Sem dependência, para servir também ao navegador.
 */
export const SENSITIVE_KEYS = [
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "email",
  "document",
  "pixKey",
  "cpf",
] as const;

export const OMITTED = "[omitido]";
