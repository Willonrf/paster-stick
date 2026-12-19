import AxeBuilder from "@axe-core/playwright";
import type { Browser } from "@playwright/test";
import { expect, test } from "./support/test";
import { PASSWORD, signUp, uniqueEmail } from "./support/accounts";

const NEW_PASSWORD = "vinil-brilho-recortado-789";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

/** Entra pela tela de login num navegador de iPhone. */
async function signInOnPhone(browser: Browser, email: string) {
  const context = await browser.newContext({ userAgent: IPHONE });
  const page = await context.newPage();
  await page.goto("/entrar");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/conta");
  return { context, page };
}

test("cliente vê os aparelhos conectados, desconecta um e troca a senha", async ({
  page,
  browser,
}) => {
  const email = uniqueEmail("aparelhos");
  await signUp(page, "Lia Vinil", email);
  const phone = await signInOnPhone(browser, email);

  await page.goto("/conta/seguranca");
  const devices = page.getByTestId("aparelhos").getByRole("listitem");
  await expect(devices).toHaveCount(2);
  await expect(devices.first()).toContainText("Este aparelho");
  await expect(devices.nth(1)).toContainText("Safari no iPhone");
  expect(
    (await new AxeBuilder({ page }).analyze()).violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    ),
  ).toEqual([]);

  // Desconecta o iPhone: ele volta para o login
  await page
    .getByRole("button", { name: /^Desconectar Safari no iPhone/ })
    .click();
  await expect(devices).toHaveCount(1);
  await phone.page.goto("/conta");
  await expect(phone.page).toHaveURL(/\/entrar\?proximo=/);
  await phone.context.close();

  // Troca de senha: a atual errada é recusada; a certa troca e derruba os outros
  const again = await signInOnPhone(browser, email);
  await page.reload();
  await expect(devices).toHaveCount(2);
  const form = page.getByRole("region", { name: "Trocar a senha" });
  await form.getByLabel("Senha atual").fill("senha-errada-000");
  await form.getByLabel("Senha nova", { exact: true }).fill(NEW_PASSWORD);
  await form.getByLabel("Repita a senha nova").fill(NEW_PASSWORD);
  await form.getByRole("button", { name: "Trocar a senha" }).click();
  await expect(form.getByRole("alert")).toHaveText(
    "A senha atual está incorreta.",
  );

  await form.getByLabel("Senha atual").fill(PASSWORD);
  await form.getByLabel("Senha nova", { exact: true }).fill(NEW_PASSWORD);
  await form.getByLabel("Repita a senha nova").fill(NEW_PASSWORD);
  await form.getByRole("button", { name: "Trocar a senha" }).click();
  await expect(form.getByRole("status")).toContainText("Senha trocada.");
  await expect(devices).toHaveCount(1);

  await again.page.goto("/conta");
  await expect(again.page).toHaveURL(/\/entrar\?proximo=/);
  await again.page.getByLabel("E-mail", { exact: true }).fill(email);
  await again.page.getByLabel("Senha").fill(NEW_PASSWORD);
  await again.page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(again.page).toHaveURL("/conta");

  // "Sair de todos os outros aparelhos"
  await page.reload();
  await expect(devices).toHaveCount(2);
  await page
    .getByRole("button", { name: "Sair de todos os outros aparelhos" })
    .click();
  await expect(devices).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Sair de todos os outros aparelhos" }),
  ).toHaveCount(0);
  await again.page.goto("/conta");
  await expect(again.page).toHaveURL(/\/entrar\?proximo=/);
  await again.context.close();
});
