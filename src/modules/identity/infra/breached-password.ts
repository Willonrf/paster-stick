import { APIError } from "better-auth/api";
import { loggerFor } from "@/shared/log";

/** Diz se a senha aparece em vazamentos conhecidos. */
export type BreachCheck = (password: string) => Promise<boolean>;

/** Rotas que gravam senha nova e o campo do corpo onde ela vem. */
const NEW_PASSWORD_FIELD: Record<string, string> = {
  "/sign-up/email": "password",
  "/change-password": "newPassword",
  "/reset-password": "newPassword",
};

export const BREACHED_PASSWORD_MESSAGE =
  "Esta senha aparece em vazamentos de dados de outros sites. Escolha outra.";

const log = loggerFor("identity");

/**
 * AS1: antes de gravar uma senha nova, confere se ela aparece em vazamentos
 * (Have I Been Pwned, por k-anonimato: só os 5 primeiros caracteres do hash
 * SHA-1 saem do servidor). Se o serviço não responder, a senha passa e fica
 * o aviso no log: o cadastro dentro do checkout não pode parar por isso.
 */
export async function rejectBreachedPassword(
  ctx: { path?: string; body?: unknown },
  check: BreachCheck | undefined,
) {
  const field = check && ctx.path ? NEW_PASSWORD_FIELD[ctx.path] : undefined;
  if (!field) return;
  const password = (ctx.body as Record<string, unknown> | undefined)?.[field];
  if (typeof password !== "string" || !password) return;
  let breached: boolean;
  try {
    breached = await check!(password);
  } catch (error) {
    log.warn(
      { err: error, path: ctx.path },
      "conferência de senha vazada indisponível; senha aceita sem ela",
    );
    return;
  }
  if (breached) {
    throw new APIError("BAD_REQUEST", {
      code: "PASSWORD_COMPROMISED",
      message: BREACHED_PASSWORD_MESSAGE,
    });
  }
}
