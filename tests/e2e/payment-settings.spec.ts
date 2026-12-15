import { expect, test } from "@playwright/test";
import { signUpStaff } from "./support/accounts";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("ADMIN configura o parcelamento e a loja mostra a regra nova", async ({
  page,
  browser,
}) => {
  await signUpStaff(page, "Ana Pagamentos", ["ADMIN"]);
  await page
    .getByRole("navigation", { name: "Seções" })
    .getByRole("link", { name: "Pagamentos" })
    .click();
  await expect(page).toHaveURL("/adm/pagamentos");
  await expect(
    page.getByRole("heading", { name: "Parcelamento no cartão de crédito" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  const save = async (max: string, min: string) => {
    await page.getByLabel("Parcelas no máximo").selectOption(max);
    await page.getByLabel("Parcela mínima (R$)").fill(min);
    await page.getByRole("button", { name: "Salvar parcelamento" }).click();
    await expect(page.getByText("Parcelamento salvo.")).toBeVisible();
  };
  try {
    await save("6", "20,00");
    const table = page.getByRole("table", { name: "Como fica hoje" });
    await expect(table).toContainText("R$ 25,00à vista");
    await expect(table).toContainText("R$ 80,004 × R$ 20,00");
    await expect(table).toContainText("R$ 200,006 × R$ 33,34");
    // Parcela mínima inválida não grava
    await page.getByLabel("Parcela mínima (R$)").fill("abc");
    await page.getByRole("button", { name: "Salvar parcelamento" }).click();
    await expect(page.getByText("Parcela mínima inválida")).toBeVisible();

    // A ajuda (e o FAQPage) acompanham a regra
    const visitor = await (await browser.newContext()).newPage();
    await visitor.goto("/ajuda");
    await expect(visitor.getByRole("main")).toContainText(
      "cartão de crédito em até 6 vezes",
    );
    await visitor.close();
  } finally {
    // Volta ao padrão: os outros testes rodam em paralelo no mesmo banco
    await page.goto("/adm/pagamentos");
    await save("3", "");
  }

  // Só ADMIN
  const operator = await (await browser.newContext()).newPage();
  await signUpStaff(operator, "Rui Pagamentos", ["OPERADOR_PRODUCAO"]);
  await operator.goto("/adm/pagamentos");
  await expect(operator).toHaveURL(/\/acesso-negado/);
  await operator.close();
});
