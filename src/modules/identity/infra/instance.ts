import { mailerFromEnv } from "@/shared/mail";
import { authDepsFromEnv, createAuth, type Auth } from "./auth";

const globalForAuth = globalThis as unknown as { auth?: Auth };

/** Instância única do Better Auth, criada sob demanda a partir das variáveis de ambiente. */
export function getAuth(): Auth {
  globalForAuth.auth ??= createAuth(authDepsFromEnv(mailerFromEnv()));
  return globalForAuth.auth;
}
