import { expect, test } from "@playwright/test";
import { signUp, signUpStaff, uniqueEmail } from "./support/accounts";
import { seedDeadLetter, uniqueSuffix } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("admin encerra um evento da dead letter e vê a ação na auditoria", async ({
  page,
}) => {
  const type = `e2e.teste_${uniqueSuffix()}`;
  await seedDeadLetter(type);
  await signUpStaff(page, "Ari Auditora", ["ADMIN"]);

  await page.getByRole("link", { name: "Fila" }).click();
  await expect(
    page.getByRole("heading", { name: "Fila de eventos" }),
  ).toBeVisible();
  const card = page.getByRole("listitem").filter({ hasText: type });
  await expect(card).toContainText("Falha simulada no E2E");
  await expectNoSeriousA11yViolations(page);
  // Conteúdo longo não alarga a página no celular
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await card.getByLabel("O que foi feito").fill("Resolvido à mão no E2E");
  await card.getByRole("button", { name: "Encerrar sem reprocessar" }).click();
  const dialog = page.getByRole("dialog", { name: `Encerrar ${type}?` });
  await expectNoSeriousA11yViolations(page);
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(card).toHaveCount(0);

  await page.getByRole("link", { name: "Encerrados" }).click();
  await expect(
    page.getByRole("listitem").filter({ hasText: type }),
  ).toContainText("encerrado em");

  await page.getByRole("link", { name: "Auditoria" }).click();
  await page.getByLabel("Área").selectOption({ label: "Fila de eventos" });
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page).toHaveURL(/contexto=fila/);
  const row = page
    .getByRole("row")
    .filter({ hasText: "evento descartado" })
    .filter({ hasText: "Ari Auditora" })
    .first();
  await expect(row).toBeVisible();
  await row.getByText("Antes e depois").click();
  await expect(row).toContainText("Resolvido à mão no E2E");
  await expectNoSeriousA11yViolations(page);
});

test("auditoria e fila são só do ADMIN", async ({ page, browser }) => {
  await signUpStaff(page, "Rui Operador", ["OPERADOR_PRODUCAO"]);
  await expect(page.getByRole("link", { name: "Auditoria" })).toHaveCount(0);
  for (const path of ["/adm/auditoria", "/adm/fila"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", {
        name: "Esta área não está disponível para a sua conta.",
      }),
    ).toBeVisible();
  }

  const customer = await (await browser.newContext()).newPage();
  await signUp(customer, "Lia Cliente", uniqueEmail("cliente-auditoria"));
  for (const path of ["/adm/auditoria", "/adm/fila"]) {
    expect((await customer.goto(path))?.status()).toBe(403);
  }
});
