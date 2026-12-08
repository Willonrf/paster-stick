import { expect, test } from "@playwright/test";
import { signUpStaff } from "./support/accounts";
import { configureShipping, emailsSentTo } from "./support/db";
import {
  buyWithPix,
  expectNoSeriousA11yViolations,
  orderStatus,
} from "./support/shop";

test.beforeAll(configureShipping);
test.describe.configure({ timeout: 90_000 });

test("cliente cancela o pedido pago e recebe o reembolso", async ({ page }) => {
  const order = await buyWithPix(page, "Teo Desistente");
  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  const dialog = page.getByRole("dialog", { name: /Cancelar o pedido/ });
  await expect(dialog).toContainText("Devolvemos");
  await expectNoSeriousA11yViolations(page);

  // Desistir na confirmação não cancela
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(orderStatus(page)).toHaveText("Pagamento confirmado");

  await page.getByRole("button", { name: "Cancelar pedido" }).click();
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(orderStatus(page)).toHaveText("Cancelado");
  await expect(
    page.getByRole("button", { name: "Cancelar pedido" }),
  ).toHaveCount(0);

  // O worker reembolsa pelo mesmo meio (gateway simulado no E2E)
  await expect(async () => {
    await page.reload();
    await expect(page.getByText(/Reembolso de R\$\s[\d,]+ feito/)).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
  await expectNoSeriousA11yViolations(page);
  await expect
    .poll(() => emailsSentTo(order.email), { timeout: 15_000 })
    .toContain("pedido_cancelado");
});

test("equipe cancela o pedido com motivo; o pagamento é reembolsado", async ({
  page,
  browser,
}) => {
  const customer = await (await browser.newContext()).newPage();
  const order = await buyWithPix(customer, "Vera Atendida");

  const staff = page;
  await signUpStaff(staff, "Ari Atendimento", ["OPERADOR_PRODUCAO"]);
  await staff.goto(order.path.replace("/clientzone/conta", "/adm"));
  const payments = staff.getByRole("region", { name: "Pagamentos" });
  await expect(payments).toContainText("Pix");
  await expect(payments).toContainText("Aprovado");

  const cancel = staff.getByRole("region", { name: "Cancelar pedido" });
  await cancel.getByLabel("Motivo do cancelamento").fill("Endereço errado");
  await cancel.getByRole("button", { name: "Cancelar pedido" }).click();
  const dialog = staff.getByRole("dialog", { name: /Cancelar o pedido/ });
  await expect(dialog).toContainText("devolvido pelo Mercado Pago");
  await expectNoSeriousA11yViolations(staff);
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(staff.locator(".status")).toHaveText("Cancelado");
  await expect(
    staff.getByRole("listitem").filter({ hasText: "Endereço errado" }),
  ).toContainText("Você");

  await expect(async () => {
    await staff.reload();
    await expect(payments).toContainText("Reembolsado", { timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expectNoSeriousA11yViolations(staff);

  await customer.goto(order.path);
  await expect(orderStatus(customer)).toHaveText("Cancelado");
  await expect(customer.getByText("Endereço errado")).toBeVisible();
});
