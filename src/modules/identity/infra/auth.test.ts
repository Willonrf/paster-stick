import { describe, expect, it } from "vitest";
import { createMemoryMailer } from "@/shared/mail";
import { authDepsFromEnv } from "./auth";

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
