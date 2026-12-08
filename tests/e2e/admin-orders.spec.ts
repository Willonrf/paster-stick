import { expect, test } from "@playwright/test";
import { signUpStaff } from "./support/accounts";
import { configureShipping, emailsSentTo } from "./support/db";
import {
  buyWithPix,
  expectNoSeriousA11yViolations,
  orderStatus,
} from "./support/shop";

/** Chave de NF-e válida (modelo 55, dígito verificador) para o número dado. */
function accessKey(number: number) {
  const first43 = `43261212345678000195550010${String(number).padStart(8, "0")}112345678`;
  let sum = 0;
  for (let i = 0; i < 43; i++) {
    sum += Number(first43[i]) * (2 + ((42 - i) % 8));
  }
  const rest = sum % 11;
  return first43 + (rest < 2 ? 0 : 11 - rest);
}

test.beforeAll(configureShipping);
// Compra, conta da equipe com 2FA e as transições: mais longo que o padrão
test.describe.configure({ timeout: 90_000 });

test("equipe encontra o pedido pago e registra a NF-e com confirmação", async ({
  page,
  browser,
}) => {
  // Cliente em outro contexto; a equipe usa a página do teste (desktop e mobile)
  const customer = await (await browser.newContext()).newPage();
  const order = await buyWithPix(customer, "Lia Faturada");
  const number = Number(order.number.slice(1));

  // O cliente não entra no /adm
  expect((await customer.goto("/adm/pedidos"))?.status()).toBe(403);
  await expect(
    customer.getByRole("heading", {
      name: "Esta área não está disponível para a sua conta.",
    }),
  ).toBeVisible();

  const staff = page;
  await signUpStaff(staff, "Ari Admin", ["ADMIN"]);
  await staff.getByRole("link", { name: "Pedidos" }).click();
  await staff.getByLabel("Buscar").fill(order.number);
  await staff.getByRole("button", { name: "Buscar" }).click();
  const row = staff.getByRole("row", { name: new RegExp(order.number) });
  await expect(row).toContainText("Pagamento confirmado");
  await expect(row).toContainText(order.email);
  await expectNoSeriousA11yViolations(staff);

  await row.getByRole("link", { name: order.number }).click();
  await expect(
    staff.getByRole("heading", { name: `Pedido ${order.number}` }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(staff);

  // Número que não confere com a chave: a regra explica, nada muda
  await staff.getByLabel("Número da NF-e").fill(String(number + 1));
  await staff.getByLabel("Chave de acesso").fill(accessKey(number));
  const submit = staff.getByRole("button", {
    name: "Registrar NF-e e faturar",
  });
  await submit.click();
  const dialog = staff.getByRole("dialog", { name: /Faturar o pedido/ });
  await expect(dialog).toBeVisible();
  await expectNoSeriousA11yViolations(staff);
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(staff.getByRole("main").getByRole("alert")).toContainText(
    "não confere com a chave",
  );

  // Desistir na confirmação não envia nada
  await staff.getByLabel("Número da NF-e").fill(String(number));
  await submit.click();
  await dialog.getByRole("button", { name: "Voltar" }).click();
  await expect(dialog).toBeHidden();
  await expect(staff.locator(".status")).toHaveText("Pagamento confirmado");

  await submit.click();
  await dialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(staff.locator(".status")).toHaveText("Nota fiscal emitida");
  await expect(
    staff.getByRole("region", { name: "Nota fiscal" }),
  ).toContainText(`NF-e nº ${number}`);
  await expect(
    staff.getByRole("listitem").filter({ hasText: "Você" }),
  ).toContainText(`NF-e nº ${number}`);

  // O cliente vê a etapa e recebe o e-mail
  await customer.goto(order.path);
  await expect(orderStatus(customer)).toHaveText("Nota fiscal emitida");
  await expect
    .poll(() => emailsSentTo(order.email), { timeout: 15_000 })
    .toContain("pedido_faturado");
});
