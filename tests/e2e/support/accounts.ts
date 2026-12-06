import { expect, type Page } from "@playwright/test";
import * as OTPAuth from "otpauth";
import { Client } from "pg";

export const PASSWORD = "adesivo-holografico-123";

export const uniqueEmail = (prefix: string) =>
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@exemplo.com`;

export async function signUp(page: Page, name: string, email: string) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL("/clientzone/conta");
}

export async function signIn(page: Page, email: string, next?: string) {
  await page.goto(
    next ? `/entrar?proximo=${encodeURIComponent(next)}` : "/entrar",
  );
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

/** Concede papéis direto no banco (como o script identity:grant). */
export async function setRoles(email: string, roles: string[]) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query("UPDATE users SET roles = $1::jsonb WHERE email = $2", [
      JSON.stringify(roles),
      email,
    ]);
  } finally {
    await client.end();
  }
}

/** Gera códigos como um app autenticador, sem repetir o último usado. */
export function authenticator(secret: string) {
  const totp = new OTPAuth.TOTP({ secret: OTPAuth.Secret.fromBase32(secret) });
  let last = "";
  return async () => {
    let code = totp.generate();
    while (code === last) {
      await new Promise((r) => setTimeout(r, 1_000));
      code = totp.generate();
    }
    last = code;
    return code;
  };
}
