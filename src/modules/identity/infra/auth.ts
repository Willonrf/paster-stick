import { betterAuth, type BetterAuthOptions } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { magicLink, twoFactor } from "better-auth/plugins";
import { Pool } from "pg";
import { magicLinkEmail } from "@/modules/notification";
import type { Mailer } from "@/shared/mail";
import { isStaff, parseRoles } from "../domain/roles";
import { loginLockoutHooks } from "./login-lockout";
import { hashPassword, verifyPassword } from "./password";

export interface AuthDeps {
  databaseUrl: string;
  secret: string;
  baseURL: string;
  mailer: Mailer;
  /** Origens extras aceitas além de baseURL (ex.: localhost encaminhado pelo Codespaces). */
  trustedOrigins?: string[];
  /** Rate limit ligado (padrão: só em produção). */
  rateLimit?: boolean;
}

const timestamps = { createdAt: "created_at", updatedAt: "updated_at" };

/**
 * Opções do Better Auth com tabelas e colunas em snake_case.
 * Mudou algo que afeta o schema? Rode `npm run auth:schema` e crie a migração.
 */
export function authOptions(deps: AuthDeps) {
  const pool = new Pool({ connectionString: deps.databaseUrl });

  async function rolesOf(email: string) {
    const { rows } = await pool.query<{ roles: unknown }>(
      "SELECT roles FROM users WHERE email = $1",
      [email.toLowerCase()],
    );
    return parseRoles(rows[0]?.roles);
  }

  return {
    appName: "Paster Stick",
    baseURL: deps.baseURL,
    trustedOrigins: deps.trustedOrigins,
    secret: deps.secret,
    database: pool,
    advanced: { database: { generateId: "uuid" } },
    user: {
      modelName: "users",
      fields: { ...timestamps, emailVerified: "email_verified" },
      additionalFields: {
        // input: false impede que o cadastro escolha o próprio papel
        roles: {
          type: "string[]",
          required: false,
          input: false,
          defaultValue: ["CLIENTE"],
        },
      },
    },
    session: {
      modelName: "sessions",
      fields: {
        ...timestamps,
        expiresAt: "expires_at",
        ipAddress: "ip_address",
        userAgent: "user_agent",
        userId: "user_id",
      },
    },
    account: {
      modelName: "accounts",
      fields: {
        ...timestamps,
        accountId: "account_id",
        providerId: "provider_id",
        userId: "user_id",
        accessToken: "access_token",
        refreshToken: "refresh_token",
        idToken: "id_token",
        accessTokenExpiresAt: "access_token_expires_at",
        refreshTokenExpiresAt: "refresh_token_expires_at",
      },
    },
    verification: {
      modelName: "verifications",
      fields: { ...timestamps, expiresAt: "expires_at" },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    // Bloqueio progressivo por conta no login por senha (sempre ligado)
    hooks: loginLockoutHooks(pool),
    rateLimit: {
      enabled: deps.rateLimit,
      storage: "database",
      modelName: "rate_limits",
      fields: { lastRequest: "last_request" },
      customRules: {
        "/sign-in/*": { window: 60, max: 5 },
        "/sign-up/*": { window: 60, max: 3 },
        "/two-factor/*": { window: 60, max: 5 },
      },
    },
    plugins: [
      magicLink({
        expiresIn: 600,
        async sendMagicLink({ email, url }) {
          // A equipe entra só com senha + 2FA: o link mágico pularia o segundo fator.
          // Resposta igual para não revelar quais e-mails são da equipe.
          if (isStaff({ roles: await rolesOf(email) })) return;
          await deps.mailer.send({ to: email, ...magicLinkEmail({ url }) });
        },
      }),
      twoFactor({
        issuer: "Paster Stick",
        schema: {
          user: { fields: { twoFactorEnabled: "two_factor_enabled" } },
          twoFactor: {
            modelName: "two_factors",
            fields: {
              backupCodes: "backup_codes",
              userId: "user_id",
              failedVerificationCount: "failed_verification_count",
              lockedUntil: "locked_until",
            },
          },
        },
      }),
      nextCookies(), // precisa ser o último: grava cookies nas Server Actions
    ],
  } satisfies BetterAuthOptions;
}

export function createAuth(deps: AuthDeps) {
  return betterAuth(authOptions(deps));
}

export type Auth = ReturnType<typeof createAuth>;

export function authDepsFromEnv(
  mailer: Mailer,
  env: NodeJS.ProcessEnv = process.env,
): AuthDeps {
  const required = (name: string) => {
    const value = env[name];
    if (!value) throw new Error(`${name} não definida`);
    return value;
  };
  return {
    databaseUrl: required("DATABASE_URL"),
    secret: required("BETTER_AUTH_SECRET"),
    baseURL: required("BETTER_AUTH_URL"),
    mailer,
    trustedOrigins: (env.TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    // AUTH_RATE_LIMIT=off desliga em testes E2E contra o build de produção
    rateLimit:
      env.AUTH_RATE_LIMIT === undefined
        ? env.NODE_ENV === "production"
        : env.AUTH_RATE_LIMIT !== "off",
  };
}
