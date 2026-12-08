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

  // Outra aba com o pedido aberto antes do faturamento (versão antiga)
  const staleTab = await staff.context().newPage();
  await staleTab.goto(staff.url());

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

  // A aba antiga tenta faturar de novo: recusa sem gravar nada
  await staleTab.getByLabel("Número da NF-e").fill(String(number));
  await staleTab.getByLabel("Chave de acesso").fill(accessKey(number));
  await staleTab
    .getByRole("button", { name: "Registrar NF-e e faturar" })
    .click();
  await staleTab
    .getByRole("dialog", { name: /Faturar o pedido/ })
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(staleTab.getByRole("main").getByRole("alert")).toContainText(
    "alterado por outra pessoa",
  );
  await staleTab.close();

  // O cliente vê a etapa e recebe o e-mail
  await customer.goto(order.path);
  await expect(orderStatus(customer)).toHaveText("Nota fiscal emitida");
  await expect
    .poll(() => emailsSentTo(order.email), { timeout: 15_000 })
    .toContain("pedido_faturado");

  // Produção: o worker cria um item na fila do quadro para cada adesivo
  await staff.getByRole("link", { name: "quadro de produção" }).click();
  await staff.getByLabel("Material").selectOption({ label: "Vinil brilho" });
  await staff.getByLabel("Tamanho").selectOption({ label: "8 cm" });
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
  // medidas reais do formato (quadrado) no cartão do quadro
  await expect(card("Na fila")).toContainText("8 × 8 cm · Vinil brilho");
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

  // Um e-mail ao cliente em cada etapa do ciclo
  await expect
    .poll(() => emailsSentTo(order.email), { timeout: 15_000 })
    .toEqual(
      expect.arrayContaining([
        "pedido_pago",
        "pedido_faturado",
        "pedido_em_producao",
        "pedido_pronto_para_envio",
        "pedido_enviado",
        "pedido_entregue",
      ]),
    );

  // O cliente vê cada etapa com a data
  await customer.goto(order.path);
  await expect(orderStatus(customer)).toHaveText("Entregue");
  const timeline = customer.locator("ol.timeline");
  for (const step of [
    "Pagamento confirmado",
    "Nota fiscal emitida",
    "Em produção",
    "Pronto para envio",
    "Enviado",
    "Entregue",
  ]) {
    await expect(
      timeline.getByRole("listitem").filter({ hasText: step }),
    ).toContainText(/\d{2}\/\d{2}\/\d{4}/);
  }
  await expect(timeline.locator('[aria-current="step"]')).toHaveText(
    /^Entregue/,
  );

  // Na lista, o atalho por situação acha o pedido entregue
  await staff.getByRole("link", { name: "Pedidos", exact: true }).click();
  await staff.getByRole("link", { name: /^Entregue \d+$/ }).click();
  await expect(staff).toHaveURL(/status=ENTREGUE/);
  await expect(
    staff.getByRole("row", { name: new RegExp(`${order.number}(?!\\d)`) }),
  ).toContainText("Entregue");

  // A auditoria guarda quem fez cada passo da equipe neste pedido
  const orderId = order.path.split("/").at(-1)!;
  await staff.goto(`/adm/auditoria?busca=${orderId}`);
  const audited = staff.getByRole("row").filter({ hasText: "Ari Admin" });
  for (const action of [
    "nota fiscal registrada",
    "etiqueta comprada",
    "pedido enviado",
    "entrega confirmada",
  ]) {
    await expect(audited.filter({ hasText: action })).toHaveCount(1);
  }
});

test("operador de produção acompanha os pedidos, mas não fatura", async ({
  page,
  browser,
}) => {
  const customer = await (await browser.newContext()).newPage();
  const order = await buyWithPix(customer, "Rui Aguardando");

  await signUpStaff(page, "Ola Operadora", ["OPERADOR_PRODUCAO"]);
  await expect(page.getByRole("link", { name: "Catálogo" })).toHaveCount(0);
  await page.getByRole("link", { name: "Pedidos" }).click();
  await page.getByRole("link", { name: /^Pagamento confirmado \d+$/ }).click();
  await expect(page).toHaveURL(/status=PAGO/);
  await page.getByLabel("Buscar").fill(order.number);
  await page.getByRole("button", { name: "Buscar" }).click();
  await page.getByRole("link", { name: order.number }).click();

  await expect(page.locator(".status")).toHaveText("Pagamento confirmado");
  await expect(
    page.getByText("Aguardando a nota fiscal, registrada pelo administrador."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Registrar NF-e e faturar" }),
  ).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);
});
