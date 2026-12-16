import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { PASSWORD, signUp, uniqueEmail } from "./support/accounts";
import { withDb } from "./support/db";

const NEW_PASSWORD = "vinil-fosco-recortado-456";

/** Token do último pedido de senha nova (o e-mail sai no terminal). */
async function resetToken(email: string) {
  return withDb(async (db) => {
    const { rows } = await db.query<{ identifier: string }>(
      `SELECT v.identifier FROM verifications v
         JOIN users u ON u.id::text = v.value
        WHERE u.email = $1 AND v.identifier LIKE 'reset-password:%'
        ORDER BY v.created_at DESC LIMIT 1`,
      [email],
    );
    return rows[0]?.identifier.replace("reset-password:", "");
  });
}

async function requestReset(page: Page, email: string) {
  await page.goto("/entrar");
  await page.getByRole("link", { name: "Esqueci a senha" }).click();
  await expect(page).toHaveURL("/esqueci-a-senha");
  await page.getByLabel("E-mail").fill(email);
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "Se houver uma conta com este e-mail, enviamos um link",
  );
}

test("cliente cria uma senha nova pelo e-mail e os outros acessos caem", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail("senha");
  await signUp(page, "Bia Recorte", email);

  // Outro aparelho continua logado até a troca
  const other = await browser.newContext();
  const otherPage = await other.newPage();
  await otherPage.goto("/entrar");
  await otherPage.getByLabel("E-mail", { exact: true }).fill(email);
  await otherPage.getByLabel("Senha").fill(PASSWORD);
  await otherPage.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(otherPage).toHaveURL("/conta");

  // E-mail sem conta recebe a mesma resposta (não revela quem tem cadastro)
  await requestReset(page, uniqueEmail("ninguem"));
  await requestReset(page, email);
  const token = await resetToken(email);
  expect(token).toBeTruthy();

  await page.goto(`/redefinir-senha?token=${token}`);
  await page.getByLabel("Senha nova", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Repita a senha nova").fill("outra-senha-qualquer");
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "As duas senhas precisam ser iguais.",
  );

  await page.getByLabel("Senha nova", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Repita a senha nova").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page).toHaveURL("/entrar?senha=redefinida");
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Senha nova salva. Entre com ela para continuar.",
  );

  // A sessão do outro aparelho foi encerrada
  await otherPage.goto("/conta");
  await expect(otherPage).toHaveURL(/\/entrar\?proximo=/);
  await other.close();

  // A senha antiga não vale mais; a nova, sim
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "E-mail ou senha incorretos.",
  );
  await expect(page.getByLabel("Senha")).toHaveValue("");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/conta");

  // O link é de uso único
  await page.goto(`/redefinir-senha?token=${token}`);
  await page.getByLabel("Senha nova", { exact: true }).fill(NEW_PASSWORD);
  await page.getByLabel("Repita a senha nova").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Salvar senha" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Este link é inválido ou já venceu. Peça um novo.",
  );
});

test("equipe sem 2FA não recebe link de senha nova", async ({ page }) => {
  const email = uniqueEmail("operador");
  await signUp(page, "Edu Operador", email);
  await withDb((db) =>
    db.query(
      `UPDATE users SET roles = '["OPERADOR_PRODUCAO"]' WHERE email = $1`,
      [email],
    ),
  );
  // Mesma resposta da tela, mas nenhum token é criado
  await requestReset(page, email);
  expect(await resetToken(email)).toBeUndefined();
});

test("conta nova pede a confirmação do e-mail e reenvia o link", async ({
  page,
}) => {
  const email = uniqueEmail("confirma");
  await signUp(page, "Caio Confirma", email);
  const card = page.locator(".card").filter({
    has: page.getByRole("heading", { name: "Confirme seu e-mail" }),
  });
  await expect(card).toContainText(email);
  await card.getByRole("button", { name: "Reenviar o link" }).click();
  await expect(card.getByRole("status")).toContainText(
    `Enviamos um novo link para ${email}`,
  );

  // Confirmado (pelo link), o aviso some e a volta do link agradece
  await withDb((db) =>
    db.query("UPDATE users SET email_verified = true WHERE email = $1", [
      email,
    ]),
  );
  await page.goto("/conta?email=confirmado");
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "E-mail confirmado. Obrigado!",
  );
  await expect(
    page.getByRole("heading", { name: "Confirme seu e-mail" }),
  ).toHaveCount(0);
});

for (const path of ["/esqueci-a-senha", "/redefinir-senha?token=x"]) {
  test(`${path} não tem violações sérias de acessibilidade`, async ({
    page,
  }) => {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious).toEqual([]);
  });
}
