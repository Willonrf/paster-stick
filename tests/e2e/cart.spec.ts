import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, signUp, signUpStaff, uniqueEmail } from "./support/accounts";
import {
  configureShipping,
  seedCoupon,
  seedProduct,
  uniqueSuffix,
} from "./support/db";

async function expectNoSeriousA11yViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

const summary = (page: Page) =>
  page.getByRole("complementary", { name: "Resumo do pedido" });
const summaryRow = (page: Page, label: string | RegExp) =>
  label === "Total"
    ? summary(page).locator(".summary-total")
    : summary(page).locator(".summary-list > div").filter({ hasText: label });

test.beforeAll(configureShipping);

test("cliente monta o carrinho com descontos, cupom e frete calculados no servidor", async ({
  page,
}) => {
  const product = await seedProduct(`Abacaxi Feliz ${uniqueSuffix()}`);
  const coupon = `FAS${uniqueSuffix()}`.toUpperCase().slice(0, 20);
  await seedCoupon(coupon);

  // Página do produto: frete por CEP e adicionar ao carrinho
  await page.goto(`/clientzone/produtos/${product.slug}`);
  await page.getByLabel("Tamanho e material").selectOption({
    label: "8 × 8 cm · Vinil brilho · R$ 10,00",
  });
  await page.getByLabel("Quantidade").fill("10");
  await page.getByLabel("Calcular frete").fill("96020-360");
  await page.getByRole("button", { name: "Calcular", exact: true }).click();
  const options = page.getByRole("list", { name: "Opções de frete" });
  await expect(options).toContainText("PAC (Correios)");
  await expect(options).toContainText("R$ 37,90");
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
  await expect(page.getByText("Adicionado ao carrinho.")).toBeVisible();
  const header = page.getByRole("navigation", { name: "Principal" });
  await expect(
    header.getByRole("link", { name: "Carrinho (10)" }),
  ).toBeVisible();

  await page.getByRole("link", { name: "Ver carrinho" }).click();
  await expect(page.getByRole("heading", { name: "Carrinho" })).toBeVisible();
  await expect(summaryRow(page, "Subtotal (10 adesivos)")).toContainText(
    "R$ 100,00",
  );
  await expect(summaryRow(page, "Desconto por quantidade (10%)")).toContainText(
    "R$ 10,00",
  );
  await expect(
    page.getByText(/a partir de 20 adesivos: faltam 10\./),
  ).toBeVisible();
  await expect(summaryRow(page, "Frete")).toContainText("Informe o CEP");

  // CEP lembrado da página do produto
  await expect(page.getByLabel("CEP de entrega")).toHaveValue("96020-360");
  await page.getByRole("button", { name: "Calcular frete" }).click();
  await expect(page.getByRole("radio", { name: /PAC/ })).toBeChecked();
  await expect(summaryRow(page, "Frete")).toContainText("R$ 37,90");
  await expect(summary(page)).toContainText(
    "Faltam R$ 60,00 em adesivos para o frete grátis.",
  );

  // Cupom inválido explica; válido acumula com o progressivo
  await page.getByLabel("Cupom de desconto").fill("naoexiste");
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(summary(page).getByRole("alert")).toContainText(
    "NAOEXISTE: Cupom não encontrado.",
  );
  await page.getByLabel("Cupom de desconto").fill(coupon.toLowerCase());
  await page.getByRole("button", { name: "Aplicar" }).click();
  await expect(summaryRow(page, `Cupom ${coupon}`)).toContainText("R$ 9,00");
  await expect(summaryRow(page, "Total")).toContainText("R$ 118,90");
  await expectNoSeriousA11yViolations(page);

  // Trocar o frete recalcula o total
  await page.getByRole("radio", { name: /SEDEX/ }).check();
  await expect(summaryRow(page, "Total")).toContainText("R$ 147,40");

  // 20 adesivos: 15% e frete grátis no PAC (R$ 153,00 em itens)
  await page.getByLabel(`Quantidade de ${product.name}`).fill("20");
  await page.getByRole("button", { name: "Atualizar" }).click();
  await expect(summaryRow(page, "Desconto por quantidade (15%)")).toContainText(
    "R$ 30,00",
  );
  await expect(page.getByRole("radio", { name: /PAC.*Grátis/ })).toBeVisible();
  await page.getByRole("radio", { name: /PAC/ }).check();
  await expect(summaryRow(page, "Frete")).toContainText("Grátis");
  await expect(summaryRow(page, "Total")).toContainText("R$ 153,00");

  await page.getByRole("button", { name: `Remover ${product.name}` }).click();
  await expect(page.getByText("Seu carrinho está vazio.")).toBeVisible();
  await expect(
    header.getByRole("link", { name: "Carrinho", exact: true }),
  ).toBeVisible();
});

test("carrinho anônimo vai para a conta ao entrar", async ({ page }) => {
  const product = await seedProduct(`Cacto Zen ${uniqueSuffix()}`);
  await page.goto(`/clientzone/produtos/${product.slug}`);
  await page.getByLabel("Quantidade").fill("3");
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
  await expect(page.getByText("Adicionado ao carrinho.")).toBeVisible();

  const email = uniqueEmail("carrinho");
  await signUp(page, "Caio Carrinho", email);
  await page.goto("/clientzone/carrinho");
  await expect(page.getByRole("link", { name: product.name })).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Principal" }).getByRole("link", {
      name: "Carrinho (3)",
    }),
  ).toBeVisible();

  // Sair não leva o carrinho da conta junto
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/entrar");
  await page.goto("/clientzone/carrinho");
  await expect(page.getByText("Seu carrinho está vazio.")).toBeVisible();

  // Entrar de novo traz o carrinho da conta
  await page.goto("/entrar?proximo=%2Fclientzone%2Fcarrinho");
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByRole("link", { name: product.name })).toBeVisible();
});

test("admin gerencia descontos, cupons e frete", async ({ page }) => {
  const suffix = uniqueSuffix();
  await signUpStaff(page, "Ana Preços", ["ADMIN"]);

  await page.getByRole("link", { name: "Descontos" }).click();
  await expect(
    page.getByRole("heading", { name: "Descontos e cupons" }),
  ).toBeVisible();
  // Tabelas largas rolam dentro do quadro, sem alargar a página no celular
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expectNoSeriousA11yViolations(page);

  // Faixa alta e única: não muda o preço de outros testes em paralelo
  const min = String(5000 + Math.floor(Math.random() * 4000));
  await page.getByLabel("A partir de (adesivos)").fill(min);
  await page.getByLabel("Desconto (%)").fill("30");
  await page.getByRole("button", { name: "Adicionar faixa" }).click();
  await expect(
    page.getByRole("cell", { name: `${min} adesivos`, exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: `Remover faixa de ${min} adesivos` })
    .click();
  await expect(
    page.getByRole("cell", { name: `${min} adesivos`, exact: true }),
  ).toHaveCount(0);

  const code = `ADM${suffix}`.toUpperCase().slice(0, 20);
  await page.getByLabel("Código").fill(code);
  await page.getByLabel("Tipo").selectOption("FIXO");
  await page.getByLabel("Desconto", { exact: true }).fill("5,00");
  await page.getByLabel("Subtotal mínimo (R$, opcional)").fill("40");
  await page.getByRole("button", { name: "Criar cupom" }).click();
  const row = page.getByRole("row", { name: new RegExp(code) });
  await expect(row).toContainText("R$ 5,00");
  await expect(row).toContainText("mínimo R$ 40,00");
  await expect(row).toContainText("Ativo");
  await page.getByRole("button", { name: `Desativar cupom ${code}` }).click();
  await expect(row).toContainText("Inativo");

  // Mesmo código de novo: erro explicado
  await page.getByLabel("Código").fill(code.toLowerCase());
  await page.getByLabel("Desconto", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Criar cupom" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "já existe",
  );

  await page.getByRole("link", { name: "Frete" }).click();
  await expectNoSeriousA11yViolations(page);
  await page.getByLabel("CEP de origem").fill("01310-100");
  await page.getByLabel("Frete grátis a partir de (R$)").fill("150,00");
  await page.getByRole("button", { name: "Salvar", exact: true }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "Configurações de frete salvas.",
  );

  // Remetente das etiquetas: CNPJ conferido
  const sender = page.getByRole("region", { name: "Remetente das etiquetas" });
  for (const [label, value] of [
    ["Nome ou razão social", "Paster Stick"],
    ["Telefone com DDD", "(11) 91234-5678"],
    ["E-mail", "envios@exemplo.com"],
    ["Rua", "Av. Paulista"],
    ["Número", "1000"],
    ["Bairro", "Bela Vista"],
    ["Cidade", "São Paulo"],
    ["UF", "SP"],
  ]) {
    await sender.getByLabel(label, { exact: true }).fill(value);
  }
  await sender.getByLabel("CNPJ").fill("11.222.333/0001-82");
  await sender.getByRole("button", { name: "Salvar remetente" }).click();
  await expect(sender.getByRole("alert")).toContainText("CNPJ do remetente");
  await sender.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await sender.getByRole("button", { name: "Salvar remetente" }).click();
  await expect(sender.getByRole("status")).toContainText("Remetente salvo.");
});

test("descontos e frete do /adm são só do ADMIN", async ({ page }) => {
  await signUpStaff(page, "Rui Operador", ["OPERADOR_PRODUCAO"]);
  await expect(page.getByRole("link", { name: "Descontos" })).toHaveCount(0);
  for (const path of ["/adm/descontos", "/adm/frete"]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", {
        name: "Esta área não está disponível para a sua conta.",
      }),
    ).toBeVisible();
  }
});

test("cliente não acessa descontos do /adm", async ({ page }) => {
  await signUp(page, "Lia Cliente", uniqueEmail("cliente"));
  for (const path of ["/adm/descontos", "/adm/frete"]) {
    expect((await page.goto(path))?.status()).toBe(403);
  }
});
