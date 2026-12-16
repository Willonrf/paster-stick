import type { Auth } from "./auth";

/**
 * Contas da equipe cujo link de senha nova foi autorizado por outro ADMIN
 * (AS6, `identity:reset-2fa --senha`). Sem isso, quem é da equipe e está sem
 * 2FA nem recebe o link (ver o hook em auth.ts). Vale só no processo que
 * autorizou e só durante o envio.
 */
const authorized = new Set<string>();

export const isAuthorizedPasswordReset = (userId: string) =>
  authorized.has(userId);

/** Manda o link de senha nova pelo Better Auth, com a autorização do ADMIN. */
export async function sendAuthorizedPasswordReset(
  auth: Auth,
  target: { id: string; email: string },
) {
  authorized.add(target.id);
  try {
    await auth.api.requestPasswordReset({ body: { email: target.email } });
  } finally {
    authorized.delete(target.id);
  }
}
