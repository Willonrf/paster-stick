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
  await expect(page).toHaveURL("/conta");
}

export async function signIn(page: Page, email: string, next?: string) {
  await page.goto(
    next ? `/entrar?proximo=${encodeURIComponent(next)}` : "/entrar",
  );
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

/**
 * Sai da conta: no /adm e na /creatorzone o botão fica no cabeçalho; na loja,
 * dentro do painel "Minha conta".
 */
export async function signOut(page: Page) {
  const direct = page.getByRole("banner").getByRole("button", { name: "Sair" });
  if (!(await direct.isVisible())) {
    await page.getByRole("link", { name: /^Minha conta/ }).click();
  }
  await page.getByRole("button", { name: "Sair" }).click();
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

/** Cria uma conta da equipe com os papéis dados e ativa o 2FA pela tela. */
export async function signUpStaff(
  page: Page,
  name: string,
  roles: string[],
): Promise<string> {
  return (await signUpStaffWithAuthenticator(page, name, roles)).email;
}

/** Como signUpStaff, devolvendo também o gerador de códigos do autenticador. */
export async function signUpStaffWithAuthenticator(
  page: Page,
  name: string,
  roles: string[],
): Promise<{ email: string; nextCode: () => Promise<string> }> {
  const email = uniqueEmail("equipe");
  await signUp(page, name, email);
  await setRoles(email, roles);
  await page.goto("/adm");
  await page.getByLabel("Confirme sua senha").fill(PASSWORD);
  await page
    .getByRole("button", { name: "Ativar verificação em duas etapas" })
    .click();
  const secret = (await page.getByTestId("totp-secret").textContent())!.replace(
    /\s/g,
    "",
  );
  const nextCode = authenticator(secret);
  await page.getByLabel("Código de 6 dígitos").fill(await nextCode());
  await page.getByRole("button", { name: "Confirmar e concluir" }).click();
  await expect(page).toHaveURL("/adm");
  return { email, nextCode };
}

/** Envelhece as sessões da conta (simula um login antigo). */
export async function ageSessions(email: string, minutes: number) {
  const client = new Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    await client.query(
      `UPDATE sessions SET created_at = created_at - make_interval(mins => $2)
       WHERE user_id = (SELECT id FROM users WHERE email = $1)`,
      [email, minutes],
    );
  } finally {
    await client.end();
  }
}

/** Artista com o cadastro feito, pronto para enviar artes. */
export async function readyArtist(page: Page, name: string) {
  const email = uniqueEmail("artista");
  await signUp(page, name, email);
  await setRoles(email, ["CLIENTE", "ARTISTA"]);
  await page.goto("/creatorzone/cadastro");
  await page.getByLabel("CPF ou CNPJ").fill("529.982.247-25");
  await page.getByLabel("Tipo da chave Pix").selectOption({ label: "E-mail" });
  await page.getByLabel("Chave Pix", { exact: true }).fill(email);
  await page.getByLabel(/Li e aceito o termo/).check();
  await page.getByRole("button", { name: "Concluir cadastro" }).click();
  await expect(page).toHaveURL("/creatorzone");
  return email;
}
