import { readFile } from "node:fs/promises";
import { expect, test } from "./support/test";
import { setRoles, signIn, signUp, uniqueEmail } from "./support/accounts";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("LGPD: o cliente baixa os dados e exclui a conta", async ({ page }) => {
  const email = uniqueEmail("lgpd");
  await signUp(page, "Lia Privada", email);
  await page.getByRole("link", { name: "Privacidade e dados" }).click();
  await expect(page).toHaveURL("/conta/privacidade");
  await expectNoSeriousA11yViolations(page);

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Baixar meus dados" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^paster-stick-meus-dados-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const data = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(data.conta).toMatchObject({ nome: "Lia Privada", email });
  expect(data.pedidos).toEqual([]);
  await expect(page.getByText("Arquivo gerado.")).toBeVisible();

  // Confirmação com outro e-mail: recusa
  await page.getByLabel("Digite o e-mail da conta").fill("outra@exemplo.com");
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Digite o e-mail da sua conta",
  );
  await page.getByLabel("Digite o e-mail da conta").fill(email);
  await page.getByRole("button", { name: "Excluir minha conta" }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(page).toHaveURL("/conta-excluida");
  await expect(
    page.getByRole("heading", { name: "Sua conta foi excluída" }),
  ).toBeVisible();

  // A sessão acabou e a senha não entra mais
  await page.goto("/conta");
  await expect(page).toHaveURL(/\/entrar/);
  await signIn(page, email);
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "E-mail ou senha incorretos.",
  );
});

test("LGPD: artista não exclui a conta pela tela", async ({ page }) => {
  const email = uniqueEmail("lgpd-artista");
  await signUp(page, "Rui Artista", email);
  await setRoles(email, ["CLIENTE", "ARTISTA"]);
  await page.goto("/conta/privacidade");
  await expect(
    page.getByText(/Contas de artista são encerradas/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Excluir minha conta" }),
  ).toHaveCount(0);
});

test("termos, políticas de trocas, privacidade e cookies no rodapé da loja", async ({
  page,
}) => {
  await page.goto("/");
  const footer = page.getByRole("contentinfo");
  for (const [link, heading] of [
    ["Termos de uso", "Termos de uso e condições de venda"],
    ["Trocas e devoluções", "Trocas, devoluções e cancelamento"],
    ["Privacidade", "Política de privacidade"],
    ["Cookies", "Política de cookies"],
  ]) {
    await footer.getByRole("link", { name: link, exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expectNoSeriousA11yViolations(page);
  }
  expect((await page.goto("/politicas/outra"))?.status()).toBe(404);
});
