import { describe, expect, it } from "vitest";
import { isPasswordCompromised } from "better-auth/plugins";
import { createMemoryMailer } from "@/shared/mail";
import { authDepsFromEnv, isEmailChangeToken, parseSecrets } from "./auth";

describe("authDepsFromEnv", () => {
  const mailer = createMemoryMailer();
  const env = {
    DATABASE_URL: "postgres://x",
    BETTER_AUTH_SECRET: "s",
    BETTER_AUTH_URL: "http://localhost:3000",
  };

  it("lê as variáveis e liga o rate limit só em produção", () => {
    expect(authDepsFromEnv(mailer, { ...env, NODE_ENV: "production" })).toEqual(
      {
        databaseUrl: "postgres://x",
        secret: "s",
        baseURL: "http://localhost:3000",
        mailer,
        trustedOrigins: [],
        rateLimit: true,
        passwordBreachCheck: isPasswordCompromised,
      },
    );
    expect(
      authDepsFromEnv(mailer, { ...env, NODE_ENV: "test" }).rateLimit,
    ).toBe(false);
    expect(
      authDepsFromEnv(mailer, {
        ...env,
        NODE_ENV: "production",
        AUTH_RATE_LIMIT: "off",
      }).rateLimit,
    ).toBe(false);
  });

  it("confere senha vazada só em produção, a menos que PASSWORD_BREACH_CHECK=off", () => {
    const check = (extra: {
      NODE_ENV: "production" | "test" | "development";
      PASSWORD_BREACH_CHECK?: string;
    }) => authDepsFromEnv(mailer, { ...env, ...extra }).passwordBreachCheck;
    expect(check({ NODE_ENV: "production" })).toBe(isPasswordCompromised);
    expect(check({ NODE_ENV: "test" })).toBeUndefined();
    expect(
      check({ NODE_ENV: "production", PASSWORD_BREACH_CHECK: "off" }),
    ).toBeUndefined();
    expect(
      check({ NODE_ENV: "development", PASSWORD_BREACH_CHECK: "on" }),
    ).toBe(isPasswordCompromised);
  });

  it("lê as origens extras confiáveis", () => {
    expect(
      authDepsFromEnv(mailer, {
        ...env,
        NODE_ENV: "development",
        TRUSTED_ORIGINS:
          " http://localhost:3000 , https://x-3000.app.github.dev,",
      }).trustedOrigins,
    ).toEqual(["http://localhost:3000", "https://x-3000.app.github.dev"]);
  });

  it("acusa a variável que falta", () => {
    expect(() =>
      authDepsFromEnv(mailer, {
        ...env,
        BETTER_AUTH_SECRET: "",
        NODE_ENV: "test",
      }),
    ).toThrow("BETTER_AUTH_SECRET não definida");
  });
});

describe("parseSecrets", () => {
  it("lê versao:segredo; vazio é sem rotação; formato errado é erro", () => {
    expect(parseSecrets("2:novo:com:dois-pontos, 1:antigo")).toEqual([
      { version: 2, value: "novo:com:dois-pontos" },
      { version: 1, value: "antigo" },
    ]);
    expect(parseSecrets(undefined)).toBeUndefined();
    expect(parseSecrets("  ")).toBeUndefined();
    expect(() => parseSecrets("sem-versao")).toThrow("BETTER_AUTH_SECRETS");
    expect(() => parseSecrets("1:")).toThrow("BETTER_AUTH_SECRETS");
  });
});

describe("isEmailChangeToken", () => {
  const jwt = (payload: object) =>
    `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;

  it("reconhece a troca de e-mail pelo updateTo do token", () => {
    expect(
      isEmailChangeToken(jwt({ email: "a@x.com", updateTo: "b@x.com" })),
    ).toBe(true);
    expect(isEmailChangeToken(jwt({ email: "a@x.com" }))).toBe(false);
    expect(isEmailChangeToken("lixo")).toBe(false);
    expect(isEmailChangeToken("a.%%%.b")).toBe(false);
  });
});
