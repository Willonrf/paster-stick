import { betterAuth, type BetterAuthOptions } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { createAuthMiddleware } from "better-auth/api";
import {
  isPasswordCompromised,
  magicLink,
  twoFactor,
} from "better-auth/plugins";
import { Pool } from "pg";
import {
  confirmEmailChangeEmail,
  magicLinkEmail,
  resetPasswordEmail,
  verifyEmailEmail,
} from "@/modules/notification";
import type { Mailer } from "@/shared/mail";
import { isStaff, parseRoles } from "../domain/roles";
import { isAuthorizedPasswordReset } from "./authorized-reset";
import { rejectBreachedPassword, type BreachCheck } from "./breached-password";
import { loginLockout } from "./login-lockout";
import { hashPassword, verifyPassword } from "./password";

export interface AuthDeps {
  databaseUrl: string;
  secret: string;
  /**
   * Rotação do segredo (BETTER_AUTH_SECRETS=2:novo,1:outro): a primeira
   * versão assina e cifra; `secret` vira o legado, que continua decifrando
   * o que foi gravado antes (segredos do 2FA). Roteiro em docs/operacao.md.
   */
  secrets?: { version: number; value: string }[];
  baseURL: string;
  mailer: Mailer;
  /** Origens extras aceitas além de baseURL (ex.: localhost encaminhado pelo Codespaces). */
  trustedOrigins?: string[];
  /** Rate limit ligado (padrão: só em produção). */
  rateLimit?: boolean;
  /** Conferência de senha vazada (AS1); sem ela, não confere. */
  passwordBreachCheck?: BreachCheck;
}

const timestamps = { createdAt: "created_at", updatedAt: "updated_at" };

/**
 * Opções do Better Auth com tabelas e colunas em snake_case.
 * Mudou algo que afeta o schema? Rode `npm run auth:schema` e crie a migração.
 */
export function authOptions(deps: AuthDeps) {
  const pool = new Pool({ connectionString: deps.databaseUrl });
  const lockout = loginLockout(pool);

  async function rolesOf(email: string) {
    const { rows } = await pool.query<{ roles: unknown }>(
      "SELECT roles FROM users WHERE email = $1",
      [email.toLowerCase()],
    );
    return parseRoles(rows[0]?.roles);
  }

  /** Equipe sem 2FA ativo: uma senha nova por e-mail bastaria para entrar. */
  async function staffWithoutTwoFactor(userId: string) {
    const { rows } = await pool.query<{
      roles: unknown;
      two_factor_enabled: boolean | null;
    }>("SELECT roles, two_factor_enabled FROM users WHERE id = $1", [userId]);
    const user = rows[0];
    return (
      !!user &&
      isStaff({ roles: parseRoles(user.roles) }) &&
      user.two_factor_enabled !== true
    );
  }

  return {
    appName: "Paster Stick",
    baseURL: deps.baseURL,
    trustedOrigins: deps.trustedOrigins,
    secret: deps.secret,
    secrets: deps.secrets,
    database: pool,
    advanced: { database: { generateId: "uuid" } },
    user: {
      modelName: "users",
      fields: { ...timestamps, emailVerified: "email_verified" },
      // Troca em /conta/dados: o link vai para o e-mail novo, que só vale
      // depois de confirmado (requestEmailChange exige login recente)
      changeEmail: { enabled: true },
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
    // E-mails de autenticação saem na hora pelo Mailer (levam um token
    // secreto, que não pode passar pela fila)
    emailVerification: {
      // A conta compra sem confirmar; o e-mail só conta como confirmado
      // depois do link (o link mágico também confirma)
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: 24 * 60 * 60,
      // A troca de e-mail usa o mesmo envio: o token diz se é troca
      async sendVerificationEmail({ user, url, token }) {
        const content = isEmailChangeToken(token)
          ? confirmEmailChangeEmail({ url })
          : verifyEmailEmail({ url });
        await deps.mailer.send({ to: user.email, ...content });
      },
    },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      password: { hash: hashPassword, verify: verifyPassword },
      resetPasswordTokenExpiresIn: 30 * 60,
      // Senha nova derruba todos os acessos abertos (inclusive o do invasor)
      revokeSessionsOnPasswordReset: true,
      // Equipe sem 2FA nem recebe o token: ver databaseHooks abaixo
      async sendResetPassword({ user, token }) {
        const url = new URL("/redefinir-senha", deps.baseURL);
        url.searchParams.set("token", token);
        await deps.mailer.send({
          to: user.email,
          ...resetPasswordEmail({ url: url.href }),
        });
      },
    },
    databaseHooks: {
      verification: {
        create: {
          // Equipe com 2FA: o código continua exigido no login depois da
          // troca. Sem 2FA, uma senha nova por e-mail bastaria para entrar:
          // o token nem é criado (recuperação pelo atendimento, com outro
          // ADMIN, `identity:reset-2fa --senha`). A tela responde igual, sem
          // revelar quem é da equipe.
          async before(verification) {
            if (
              verification.identifier.startsWith("reset-password:") &&
              !isAuthorizedPasswordReset(verification.value) &&
              (await staffWithoutTwoFactor(verification.value))
            ) {
              return false;
            }
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        // Senha nova que aparece em vazamentos é recusada (AS1)
        await rejectBreachedPassword(ctx, deps.passwordBreachCheck);
        // Bloqueio progressivo por conta no login por senha (sempre ligado)
        await lockout.before(ctx);
      }),
      after: createAuthMiddleware(async (ctx) => lockout.after(ctx)),
    },
    rateLimit: {
      enabled: deps.rateLimit,
      storage: "database",
      modelName: "rate_limits",
      fields: { lastRequest: "last_request" },
      customRules: {
        "/sign-in/*": { window: 60, max: 5 },
        "/sign-up/*": { window: 60, max: 3 },
        "/two-factor/*": { window: 60, max: 5 },
        "/request-password-reset": { window: 60, max: 3 },
        "/send-verification-email": { window: 60, max: 3 },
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

/**
 * O token de confirmação é um JWT do Better Auth; o da troca de e-mail traz
 * `updateTo` (o endereço novo). Só lê a carga, sem conferir a assinatura:
 * decide o texto do e-mail, não dá acesso a nada.
 */
export function isEmailChangeToken(token: string) {
  try {
    const payload = JSON.parse(
      Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"),
    ) as { updateTo?: unknown };
    return typeof payload.updateTo === "string";
  } catch {
    return false;
  }
}

export function createAuth(deps: AuthDeps) {
  return betterAuth(authOptions(deps));
}

export type Auth = ReturnType<typeof createAuth>;

/** `versao:segredo,...` → lista do Better Auth (vazia = sem rotação). */
export function parseSecrets(raw: string | undefined) {
  if (!raw?.trim()) return undefined;
  return raw.split(",").map((entry) => {
    const [version, ...value] = entry.trim().split(":");
    if (!/^\d+$/.test(version) || !value.join(":")) {
      throw new Error("BETTER_AUTH_SECRETS: use versao:segredo,versao:segredo");
    }
    return { version: Number(version), value: value.join(":") };
  });
}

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
    secrets: parseSecrets(env.BETTER_AUTH_SECRETS),
    baseURL: required("BETTER_AUTH_URL"),
    mailer,
    trustedOrigins: (env.TRUSTED_ORIGINS ?? "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean),
    // AUTH_RATE_LIMIT=off desliga em testes E2E contra o build de produção
    rateLimit: onInProduction(env, "AUTH_RATE_LIMIT"),
    // PASSWORD_BREACH_CHECK=off: o E2E não depende da API do Have I Been Pwned
    passwordBreachCheck: onInProduction(env, "PASSWORD_BREACH_CHECK")
      ? isPasswordCompromised
      : undefined,
  };
}

/** Ligado em produção; com a variável definida, `off` desliga e outro valor liga. */
function onInProduction(env: NodeJS.ProcessEnv, name: string) {
  const value = env[name];
  return value === undefined ? env.NODE_ENV === "production" : value !== "off";
}
