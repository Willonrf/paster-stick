import { APIError } from "better-auth/api";
import type { Pool } from "pg";
import { lockSecondsAfter, lockedMessage } from "../domain/login-lockout";

const SIGN_IN = "/sign-in/email";

function emailOf(body: unknown): string | null {
  const email = (body as { email?: unknown } | undefined)?.email;
  return typeof email === "string" && email.trim()
    ? email.trim().toLowerCase().slice(0, 320)
    : null;
}

/** O que os hooks do Better Auth recebem e estes usam. */
export interface AuthHookContext {
  path?: string;
  body?: unknown;
  context: { returned?: unknown };
}

/**
 * Para os hooks do Better Auth (montados em `auth.ts`): antes do login por
 * senha, recusa a conta bloqueada (sem nem conferir a senha); depois, conta a
 * falha ou zera o contador. Tabela `login_failures` (uma linha por e-mail),
 * por SQL no pool do auth.
 */
export function loginLockout(pool: Pool, now = () => new Date()) {
  return {
    async before(ctx: AuthHookContext) {
      if (ctx.path !== SIGN_IN) return;
      const email = emailOf(ctx.body);
      if (!email) return;
      const { rows } = await pool.query<{ locked_until: Date | null }>(
        "SELECT locked_until FROM login_failures WHERE email = $1",
        [email],
      );
      const lockedUntil = rows[0]?.locked_until;
      if (lockedUntil && lockedUntil > now()) {
        throw new APIError("TOO_MANY_REQUESTS", {
          code: "ACCOUNT_LOCKED",
          message: lockedMessage(lockedUntil, now()),
        });
      }
    },
    async after(ctx: AuthHookContext) {
      if (ctx.path !== SIGN_IN) return;
      const email = emailOf(ctx.body);
      if (!email) return;
      const returned = ctx.context.returned;
      const failed =
        returned instanceof Error &&
        (returned as { statusCode?: number }).statusCode === 401;
      if (!failed) {
        if (!(returned instanceof Error)) {
          await pool.query("DELETE FROM login_failures WHERE email = $1", [
            email,
          ]);
        }
        return;
      }
      // Incremento atômico (falhas de mais de 1 dia atrás não contam); o
      // tempo de bloqueio vem do domínio
      const { rows } = await pool.query<{ failures: number }>(
        `INSERT INTO login_failures (email, failures, last_failure_at)
         VALUES ($1, 1, $2)
         ON CONFLICT (email) DO UPDATE
           SET failures = CASE
                 WHEN login_failures.last_failure_at < $2::timestamptz - interval '1 day' THEN 1
                 ELSE login_failures.failures + 1 END,
               last_failure_at = $2
         RETURNING failures`,
        [email, now()],
      );
      const seconds = lockSecondsAfter(rows[0].failures);
      if (seconds > 0) {
        await pool.query(
          "UPDATE login_failures SET locked_until = $2 WHERE email = $1",
          [email, new Date(now().getTime() + seconds * 1000)],
        );
      }
    },
  };
}
