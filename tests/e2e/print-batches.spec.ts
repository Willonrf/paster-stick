import { expect, test } from "@playwright/test";
import { signUpStaff } from "./support/accounts";
import {
  configureShipping,
  seedArtworkProduct,
  uniqueSuffix,
} from "./support/db";
import {
  accessKey,
  buyWithPix,
  expectNoSeriousA11yViolations,
  orderStatus,
} from "./support/shop";

test.beforeAll(configureShipping);
// Serial: o teste das margens muda a folha que o lote usa
test.describe.configure({ timeout: 120_000, mode: "serial" });

test("lote de impressão: checklist, prévia das folhas, PDF e itens andando com o lote", async ({
  page,
  browser,
}) => {
  // Contorno: as peças encaixam pela forma do corte
  const product = await seedArtworkProduct(
    `Estrela Cadente ${uniqueSuffix()}`,
    {
      contour: true,
    },
  );
  const customer = await (await browser.newContext()).newPage();
  const order = await buyWithPix(customer, "Rui Lote", product);
  const number = Number(order.number.slice(1));

  // Equipe fatura: o worker cria o item de impressão
  const staff = page;
  await signUpStaff(staff, "Iara Produção", ["ADMIN"]);
  await staff.goto(`/adm/pedidos?q=${encodeURIComponent(order.number)}`);
  await staff
    .getByRole("row", { name: new RegExp(order.number) })
    .getByRole("link", { name: order.number })
    .click();
  await staff.getByLabel("Número da NF-e").fill(String(number));
  await staff.getByLabel("Chave de acesso").fill(accessKey(number));
  await staff.getByRole("button", { name: "Registrar NF-e e faturar" }).click();
  await staff
    .getByRole("dialog", { name: /Faturar o pedido/ })
    .getByRole("button", { name: "Confirmar" })
    .click();
  await expect(staff.locator(".status")).toHaveText("Nota fiscal emitida");

  // Checklist das impressões pendentes
  await staff.goto("/adm/producao");
  await staff.getByRole("link", { name: "Lotes de impressão" }).click();
  await expect(staff).toHaveURL("/adm/producao/lotes");
  const item = staff.getByRole("checkbox", {
    name: new RegExp(`${order.number} ${product.name}`),
  });
  await expect(async () => {
    await staff.reload();
    await expect(item).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 20_000 });
  await expectNoSeriousA11yViolations(staff);
  await item.check();
  await staff.getByRole("button", { name: "Ver prévia do lote" }).click();

  // Prévia: 2 adesivos de 8 cm numa folha A4
  await expect(
    staff.getByRole("heading", { name: "Prévia do lote" }),
  ).toBeVisible();
  await expect(staff.getByRole("main")).toContainText("2 adesivos");
  await expect(staff.getByRole("main")).toContainText("1 folha A4");
  const sheet = staff.getByRole("img", { name: "Folha 1 de 1" });
  await expect(sheet).toBeVisible();
  // A prévia desenha a linha de corte de cada peça
  const outlines = sheet.locator("path.sheet-piece");
  await expect(outlines).toHaveCount(2);
  const cutLine = await outlines.first().getAttribute("d");
  await expectNoSeriousA11yViolations(staff);
  await staff.getByRole("button", { name: "Montar lote" }).click();
  await expect(staff).toHaveURL(/\/adm\/producao\/lotes\/[0-9a-f-]{36}$/);
  const batchUrl = new URL(staff.url()).pathname;
  await expect(
    staff.getByRole("heading", { name: /^Lote #\d+$/ }),
  ).toBeVisible();

  // O worker gera o PDF e o corte
  await expect(async () => {
    await staff.reload();
    await expect(staff.getByRole("button", { name: "Imprimir" })).toBeVisible({
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
  await expectNoSeriousA11yViolations(staff);
  const pdf = await staff.request.get(`${batchUrl}/arquivos/impressao.pdf`);
  expect(pdf.status()).toBe(200);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect(pdf.headers()["x-frame-options"]).toBe("SAMEORIGIN");
  expect((await pdf.body()).subarray(0, 8).toString()).toBe("%PDF-1.7");
  const cut = await staff.request.get(`${batchUrl}/arquivos/corte-1.svg`);
  const cutSvg = await cut.text();
  expect(cutSvg).toContain('width="210mm" height="297mm"');
  // O arquivo de corte traz a mesma linha desenhada na prévia
  expect(cutSvg).toContain(`<path d="${cutLine}"/>`);
  // Fora da equipe, nada
  expect(
    (await customer.request.get(`${batchUrl}/arquivos/impressao.pdf`)).status(),
  ).toBe(403);

  // O item sai da fila do checklist e só anda pelo lote
  const advance = async (action: string, status: string) => {
    await staff.getByRole("button", { name: action }).click();
    await staff
      .getByRole("dialog", { name: `${action}?` })
      .getByRole("button", { name: "Confirmar" })
      .click();
    await expect(staff.getByRole("main").locator(".badge").first()).toHaveText(
      status,
    );
  };
  await advance("Marcar como impresso", "Impresso");
  const map = staff.getByRole("table", { name: "Folha 1" });
  await expect(map.getByRole("row")).toHaveCount(3);
  await expect(map).toContainText("Imprimindo");
  // O pedido entra em produção pelo evento (worker)
  await customer.goto(order.path);
  await expect(async () => {
    await customer.reload();
    await expect(orderStatus(customer)).toHaveText("Em produção", {
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });

  await advance("Marcar como laminado", "Laminado");
  await advance("Marcar como cortado", "Cortado");
  await advance("Marcar como conferido", "Conferido");
  await expect(map).toContainText("Concluído");
  await expect(staff.getByRole("button", { name: /^Marcar como/ })).toHaveCount(
    0,
  );

  // Todos os itens do pedido conferidos: pronto para envio
  await expect(async () => {
    await customer.reload();
    await expect(orderStatus(customer)).toHaveText("Pronto para envio", {
      timeout: 1_000,
    });
  }).toPass({ timeout: 20_000 });
});

test("ADMIN ajusta as margens da folha de impressão; a produção não", async ({
  page,
  browser,
}) => {
  await signUpStaff(page, "Ana Folha", ["ADMIN"]);
  await page.goto("/adm/producao/lotes");
  await page.getByRole("link", { name: "Folha de impressão" }).click();
  await expect(page).toHaveURL("/adm/producao/folha");
  await expect(
    page.getByRole("heading", { name: "Área útil: 174 × 260 mm" }),
  ).toBeVisible();
  const capacity = page.getByRole("table", {
    name: "Adesivos quadrados por folha",
  });
  await expect(capacity).toContainText("8 cm6");
  await expectNoSeriousA11yViolations(page);

  const save = async (left: string, right: string) => {
    await page.getByLabel("Margem esquerda").fill(left);
    await page.getByLabel("Margem direita").fill(right);
    await page.getByRole("button", { name: "Salvar folha" }).click();
  };
  try {
    await page.getByLabel("Margem esquerda").fill("10");
    await page.getByRole("button", { name: "Salvar folha" }).click();
    await expect(
      page.getByText("Margem esquerda: de 15 a 40 mm"),
    ).toBeVisible();

    await save("25", "25,5");
    await expect(page.getByText("Folha salva.")).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Área útil: 159,5 × 260 mm" }),
    ).toBeVisible();
    // 159,5 mm: um adesivo de 8 cm (84 mm) por linha
    await expect(capacity).toContainText("8 cm3");
  } finally {
    // Volta ao padrão: os lotes dos outros testes usam a folha padrão
    await page.goto("/adm/producao/folha");
    await save("18", "18");
    await expect(page.getByText("Folha salva.")).toBeVisible();
  }

  const operator = await (await browser.newContext()).newPage();
  await signUpStaff(operator, "Rui Folha", ["OPERADOR_PRODUCAO"]);
  await operator.goto("/adm/producao/lotes");
  await expect(
    operator.getByRole("link", { name: "Folha de impressão" }),
  ).toHaveCount(0);
  await operator.goto("/adm/producao/folha");
  await expect(operator).toHaveURL(/\/acesso-negado/);
  await operator.close();
});
