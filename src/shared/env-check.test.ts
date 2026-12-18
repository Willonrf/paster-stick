import { describe, expect, it } from "vitest";
import { checkEnvironment } from "./env-check";

const KEY = Buffer.alloc(32, 7).toString("base64");
const POOLER = "aws-0-sa-east-1.pooler.supabase.com";

const worker = {
  NODE_ENV: "production",
  DATABASE_URL: `postgres://u:p@${POOLER}:6543/postgres?sslmode=require&uselibpqcompat=true`,
  BETTER_AUTH_URL: "https://pasterstick.com.br",
  DATA_ENCRYPTION_KEY: KEY,
  R2_ACCOUNT_ID: "conta",
  R2_ACCESS_KEY_ID: "id",
  R2_SECRET_ACCESS_KEY: "segredo",
  R2_BUCKET: "artes",
  RESEND_API_KEY: "re_123",
  MAIL_FROM: "Paster Stick <oi@pasterstick.com.br>",
  MP_ACCESS_TOKEN: "APP_USR-123",
  SENTRY_DSN: "https://x@sentry.io/1",
  METRICS_TOKEN: "m".repeat(44),
};
const web = {
  ...worker,
  MIGRATION_DATABASE_URL: `postgres://u:p@${POOLER}:5432/postgres?sslmode=require&uselibpqcompat=true`,
  BETTER_AUTH_SECRET: "x".repeat(44),
  NEXT_PUBLIC_MP_PUBLIC_KEY: "APP_USR-abc",
  MP_WEBHOOK_SECRET: "segredo-do-webhook",
  MELHOR_ENVIO_TOKEN: "token",
  MELHOR_ENVIO_USER_AGENT: "Paster Stick (oi@pasterstick.com.br)",
  MELHOR_ENVIO_URL: "https://melhorenvio.com.br",
  NEXT_PUBLIC_SENTRY_DSN: "https://x@sentry.io/2",
  SENTRY_AUTH_TOKEN: "sntrys_abc",
  SENTRY_ORG: "paster-stick",
  SENTRY_PROJECT: "site",
};

describe("checkEnvironment", () => {
  it("troca de chave: a anterior precisa ser válida e diferente, e avisa", () => {
    const other = Buffer.alloc(32, 9).toString("base64");
    expect(
      checkEnvironment(
        { ...worker, DATA_ENCRYPTION_KEY_PREVIOUS: other },
        "worker",
      ),
    ).toEqual({
      errors: [],
      warnings: [
        expect.stringMatching(
          /^DATA_ENCRYPTION_KEY_PREVIOUS: troca de chave em andamento/,
        ),
      ],
    });
    expect(
      checkEnvironment(
        { ...worker, DATA_ENCRYPTION_KEY_PREVIOUS: KEY },
        "worker",
      ).errors,
    ).toEqual([expect.stringMatching(/igual à atual/)]);
    expect(
      checkEnvironment(
        { ...worker, DATA_ENCRYPTION_KEY_PREVIOUS: "curta" },
        "worker",
      ).errors,
    ).toEqual([expect.stringMatching(/32 bytes/)]);
  });

  it("BETTER_AUTH_SECRETS no formato versao:segredo", () => {
    const ok = `2:${"n".repeat(44)},1:${"v".repeat(44)}`;
    expect(
      checkEnvironment({ ...web, BETTER_AUTH_SECRETS: ok }, "web").errors,
    ).toEqual([]);
    for (const bad of ["sem-versao", "1:curto", `x:${"n".repeat(44)}`]) {
      expect(
        checkEnvironment({ ...web, BETTER_AUTH_SECRETS: bad }, "web").errors,
      ).toEqual([expect.stringMatching(/^BETTER_AUTH_SECRETS/)]);
    }
  });

  it("METRICS_TOKEN do worker: ausente avisa, curta é erro", () => {
    const withoutToken = { ...worker, METRICS_TOKEN: undefined };
    expect(checkEnvironment(withoutToken, "worker").warnings).toEqual([
      "METRICS_TOKEN: vazia, o /metrics do worker fica desligado.",
    ]);
    expect(
      checkEnvironment({ ...worker, METRICS_TOKEN: "curta" }, "worker").errors,
    ).toEqual([expect.stringMatching(/^METRICS_TOKEN: curta demais/)]);
  });

  it("source maps do Sentry: sem token avisa, token sem destino é erro", () => {
    expect(
      checkEnvironment({ ...web, SENTRY_AUTH_TOKEN: undefined }, "web")
        .warnings,
    ).toEqual([expect.stringMatching(/^SENTRY_AUTH_TOKEN: vazia/)]);
    expect(
      checkEnvironment({ ...web, SENTRY_PROJECT: undefined }, "web").errors,
    ).toEqual([expect.stringMatching(/^SENTRY_ORG e SENTRY_PROJECT/)]);
  });

  it("ambiente completo de produção passa sem erro nem aviso", () => {
    expect(checkEnvironment(web, "web")).toEqual({ errors: [], warnings: [] });
    expect(checkEnvironment(worker, "worker")).toEqual({
      errors: [],
      warnings: [],
    });
  });

  it("o worker precisa da chave de cifra e do R2 (lê pedidos e gera arquivos)", () => {
    const { errors } = checkEnvironment(
      { ...worker, DATA_ENCRYPTION_KEY: "", R2_BUCKET: undefined },
      "worker",
    );
    expect(errors).toEqual([
      expect.stringContaining("DATA_ENCRYPTION_KEY: obrigatória"),
      expect.stringContaining("R2_BUCKET: obrigatória"),
    ]);
  });

  it("recusa os atalhos de teste e as credenciais de sandbox", () => {
    const { errors } = checkEnvironment(
      {
        ...web,
        PAYMENT_GATEWAY: "simulado",
        AUTH_RATE_LIMIT: "off",
        PASSWORD_BREACH_CHECK: "off",
        MP_ACCESS_TOKEN: "TEST-1",
        MELHOR_ENVIO_URL: "https://sandbox.melhorenvio.com.br",
      },
      "web",
    );
    expect(errors).toEqual([
      expect.stringContaining("PAYMENT_GATEWAY=simulado"),
      expect.stringContaining("AUTH_RATE_LIMIT=off"),
      expect.stringContaining("PASSWORD_BREACH_CHECK=off"),
      expect.stringContaining("MP_ACCESS_TOKEN: credencial de teste"),
      expect.stringContaining("MELHOR_ENVIO_URL"),
    ]);
  });

  it("confere formato: chave de 32 bytes, https, portas do pooler do Supabase", () => {
    const { errors } = checkEnvironment(
      {
        ...web,
        DATA_ENCRYPTION_KEY: Buffer.alloc(16).toString("base64"),
        BETTER_AUTH_URL: "http://pasterstick.com.br",
        BETTER_AUTH_SECRET: "curta",
        DATABASE_URL: `postgres://u:p@${POOLER}:5432/postgres?sslmode=require&uselibpqcompat=true`,
        MIGRATION_DATABASE_URL: `postgres://u:p@${POOLER}:5432/postgres`,
      },
      "web",
    );
    expect(errors).toEqual([
      expect.stringContaining(
        "DATABASE_URL: no Supabase use o pooler em modo transação (porta 6543)",
      ),
      expect.stringContaining("MIGRATION_DATABASE_URL: falta ?sslmode=require"),
      expect.stringContaining("BETTER_AUTH_SECRET: curta demais"),
      "BETTER_AUTH_URL: precisa ser https://.",
      expect.stringContaining("DATA_ENCRYPTION_KEY: precisa ter 32 bytes"),
    ]);
  });

  it("avisa o que não impede o deploy", () => {
    const { errors, warnings } = checkEnvironment(
      {
        ...worker,
        BETTER_AUTH_URL: "https://paster-stick.vercel.app",
        MAIL_FROM: "",
        SENTRY_DSN: undefined,
        RESEND_API_KEY: "chave",
      },
      "worker",
    );
    expect(errors).toEqual([]);
    expect(warnings).toEqual([
      expect.stringContaining(
        "paster-stick.vercel.app não parece o domínio definitivo",
      ),
      expect.stringContaining("RESEND_API_KEY: não começa com re_"),
      expect.stringContaining("MAIL_FROM: vazia"),
      expect.stringContaining("SENTRY_DSN: vazia"),
    ]);
  });

  it("banco local e worker sem NODE_ENV=production são erro", () => {
    const { errors } = checkEnvironment(
      {
        ...worker,
        NODE_ENV: undefined,
        DATABASE_URL: "postgres://paster:paster@localhost:5432/paster_stick",
      },
      "worker",
    );
    expect(errors).toEqual([
      expect.stringContaining("DATABASE_URL: aponta para um banco local"),
      expect.stringContaining("NODE_ENV"),
    ]);
  });
});
