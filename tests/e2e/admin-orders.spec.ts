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
test.describe.configure({ timeout: 120_000 });

test("equipe leva o pedido pago da nota fiscal à entrega", async ({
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

  // Produção: o worker cria um item na fila do quadro para cada adesivo
  await staff.getByRole("link", { name: "quadro de produção" }).click();
  await staff.getByLabel("Material").selectOption({ label: "Vinil brilho" });
  await staff.getByLabel("Tamanho").selectOption({ label: "8 × 8 cm" });
  await staff.getByRole("button", { name: "Filtrar" }).click();
  await expect(staff).toHaveURL(/material=VINIL_BRILHO&tamanho=8x8/);
  const column = (name: string) =>
    staff.getByRole("region", { name: new RegExp(`^${name}`) });
  const card = (name: string) =>
    column(name)
      .getByRole("listitem")
      .filter({ hasText: new RegExp(`${order.number}(?!\\d)`) });
  await expect(async () => {
    await staff.reload();
    await expect(card("Na fila")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expectNoSeriousA11yViolations(staff);

  const move = async (from: string, to: string) => {
    await card(from)
      .getByRole("button", { name: new RegExp(`^Mover para ${to}:`) })
      .click();
    await expect(card(to)).toBeVisible();
  };
  await move("Na fila", "Imprimindo");

  // Falha com motivo: o item volta para a fila e o desperdício fica registrado
  await card("Imprimindo").getByText("Registrar falha").click();
  await card("Imprimindo")
    .getByLabel("Motivo da falha")
    .fill("Cor fora do padrão");
  await card("Imprimindo")
    .getByRole("button", { name: "Voltar para a fila" })
    .click();
  await expect(card("Na fila")).toContainText(
    "1 reimpressão: Cor fora do padrão",
  );

  await move("Na fila", "Imprimindo");
  await move("Imprimindo", "Corte e acabamento");
  await move("Corte e acabamento", "Conferência");
  await move("Conferência", "Concluído");

  // Todos os itens conferidos: o pedido fica pronto para envio
  await customer.goto(order.path);
  await expect(async () => {
    await customer.reload();
    await expect(orderStatus(customer)).toHaveText("Pronto para envio", {
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
  await expect
    .poll(() => emailsSentTo(order.email), { timeout: 15_000 })
    .toEqual(
      expect.arrayContaining([
        "pedido_em_producao",
        "pedido_pronto_para_envio",
      ]),
    );

  // Expedição: etiqueta (simulada no E2E), rastreio e entrega
  await staff.goto(order.path.replace("/clientzone/conta", "/adm"));
  await expect(staff.locator(".status")).toHaveText("Pronto para envio");
  await staff.getByLabel("CPF do destinatário").fill("111.111.111-11");
  await staff.getByRole("button", { name: "Comprar etiqueta" }).click();
  const labelDialog = staff.getByRole("dialog", { name: /Comprar a etiqueta/ });
  await expect(labelDialog).toContainText("Etiqueta simulada");
  await expectNoSeriousA11yViolations(staff);
  await labelDialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(staff.getByRole("main").getByRole("alert")).toContainText(
    "CPF do destinatário inválido",
  );
  await staff.getByLabel("CPF do destinatário").fill("529.982.247-25");
  await staff.getByRole("button", { name: "Comprar etiqueta" }).click();
  await labelDialog.getByRole("button", { name: "Confirmar" }).click();
  await expect(
    staff.getByRole("link", { name: "Imprimir etiqueta" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(staff);

  // Sem digitar, vale o rastreio da transportadora
  await staff.getByRole("button", { name: "Marcar como enviado" }).click();
  await staff
    .getByRole("dialog", { name: /foi postado/ })
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(staff.getByRole("main").getByRole("status")).toContainText(
    "Postado com o rastreio",
  );
  await expect(async () => {
    await staff.reload();
    await expect(staff.locator(".status")).toHaveText("Enviado", {
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
  const tracking = staff.getByRole("link", { name: /^SM\d{9}BR$/ });
  await expect(tracking).toBeVisible();
  const code = (await tracking.textContent())!;

  await customer.goto(order.path);
  await expect(orderStatus(customer)).toHaveText("Enviado");
  await expect(customer.getByRole("link", { name: code })).toHaveAttribute(
    "href",
    new RegExp(code),
  );

  await staff.getByRole("button", { name: "Confirmar entrega" }).click();
  await staff
    .getByRole("dialog", { name: /foi entregue/ })
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(staff.locator(".status")).toHaveText("Entregue");
  await expect
    .poll(() => emailsSentTo(order.email), { timeout: 15_000 })
    .toEqual(expect.arrayContaining(["pedido_enviado", "pedido_entregue"]));
});
