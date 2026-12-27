import { expect, test } from "./support/test";
import { signUpStaff } from "./support/accounts";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("painel do /adm: o ADMIN vê vendas, curadoria e repasses; a produção vê pedidos e fila", async ({
  page,
  browser,
}) => {
  await signUpStaff(page, "Ada Painel", ["ADMIN"]);
  await expect(
    page.getByRole("heading", { name: "Painel administrativo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Vendas nos últimos 30 dias" }),
  ).toBeVisible();
  for (const label of ["Vendas", "Pedidos pagos", "Ticket médio"]) {
    await expect(
      page.locator(".metrics dt").getByText(label, { exact: true }),
    ).toBeVisible();
  }
  for (const name of [
    "Pedidos por status",
    "Fila de impressão",
    "Curadoria pendente",
    "Repasses",
  ]) {
    await expect(page.getByRole("heading", { name })).toBeVisible();
  }
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: "7 dias" }).click();
  await expect(page).toHaveURL("/adm?periodo=7");
  await expect(
    page.getByRole("heading", { name: "Vendas nos últimos 7 dias" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Para revisar" }).click();
  await expect(page).toHaveURL("/adm/curadoria");

  const operator = await (await browser.newContext()).newPage();
  await signUpStaff(operator, "Rui Painel", ["OPERADOR_PRODUCAO"]);
  await expect(
    operator.getByRole("heading", { name: "Fila de impressão" }),
  ).toBeVisible();
  await expect(
    operator.getByRole("heading", { name: "Pedidos por status" }),
  ).toBeVisible();
  for (const name of [
    /Vendas nos últimos/,
    /Funil de compra/,
    "Curadoria pendente",
    "Repasses",
  ]) {
    await expect(operator.getByRole("heading", { name })).toHaveCount(0);
  }
  await operator.close();
});
