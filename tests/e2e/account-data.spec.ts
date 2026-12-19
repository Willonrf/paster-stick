import { expect, test } from "./support/test";
import { signUp, uniqueEmail } from "./support/accounts";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("cliente troca o nome e pede a troca do e-mail com confirmação", async ({
  page,
}) => {
  const email = uniqueEmail("dados");
  await signUp(page, "Teo Vinil", email);
  await page.getByRole("link", { name: "Alterar nome ou e-mail" }).click();
  await expect(page).toHaveURL("/conta/dados");
  await expectNoSeriousA11yViolations(page);

  const nameForm = page.getByRole("region", { name: "Nome" });
  await nameForm.getByLabel("Nome").fill("Teo Vinil Fosco");
  await nameForm.getByRole("button", { name: "Salvar o nome" }).click();
  await expect(nameForm.getByRole("status")).toHaveText("Nome salvo.");
  await page.goto("/conta");
  await expect(page.getByRole("heading", { name: "Olá, Teo!" })).toBeVisible();

  await page.goto("/conta/dados");
  const emailForm = page.getByRole("region", { name: "E-mail" });
  await expect(emailForm).toContainText(email);
  await emailForm.getByLabel("Novo e-mail").fill(email.toUpperCase());
  await emailForm.getByRole("button", { name: "Trocar o e-mail" }).click();
  await expect(emailForm.getByRole("alert")).toHaveText(
    "Este já é o e-mail da conta.",
  );

  const newEmail = uniqueEmail("dados-novo");
  await emailForm.getByLabel("Novo e-mail").fill(newEmail);
  await emailForm.getByRole("button", { name: "Trocar o e-mail" }).click();
  await expect(emailForm.getByRole("status")).toContainText(
    `enviamos para ele um link de confirmação`,
  );
  // Até o link ser confirmado, o e-mail da conta não muda
  await page.reload();
  await expect(emailForm).toContainText(email);

  // Volta de um link vencido
  await page.goto("/conta/dados?email=alterado&error=INVALID_TOKEN");
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "O link de confirmação é inválido ou já venceu. Peça a troca de novo.",
  );
});
