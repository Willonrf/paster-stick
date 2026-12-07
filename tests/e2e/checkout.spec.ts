import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { PASSWORD, signUp, uniqueEmail } from "./support/accounts";
import {
  configureShipping,
  emailsSentTo,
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

const status = (page: Page) => page.getByRole("main").locator(".badge");

async function addToCart(page: Page, quantity: string) {
  const product = await seedProduct(`Pastel Voador ${uniqueSuffix()}`);
  await page.goto(`/clientzone/produtos/${product.slug}`);
  await page.getByLabel("Quantidade").fill(quantity);
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
  await expect(page.getByText("Adicionado ao carrinho.")).toBeVisible();
  return product;
}

/** Endereço pelo CEP (tabela local no E2E) e número. */
async function fillAddress(page: Page) {
  await page.getByLabel("CEP", { exact: true }).fill("01310-100");
  await page.getByRole("button", { name: "Buscar CEP" }).click();
  await expect(page.getByLabel("Rua")).toHaveValue("Avenida Paulista");
  await expect(page.getByLabel("Bairro")).toHaveValue("Bela Vista");
  await expect(page.getByLabel("Cidade")).toHaveValue("São Paulo");
  await expect(page.getByLabel("UF")).toHaveValue("SP");
  await expect(page.getByRole("radio", { name: /PAC/ })).toBeChecked();
  await page.getByLabel("Número").fill("1000");
}

test.beforeAll(configureShipping);

test("cliente compra com Pix simulado, cria a conta no checkout e recebe a confirmação", async ({
  page,
}) => {
  const product = await addToCart(page, "2");
  await page.goto("/clientzone/carrinho");
  await page.getByRole("link", { name: "Finalizar compra" }).click();
  await expect(
    page.getByRole("heading", { name: "Finalizar compra" }),
  ).toBeVisible();

  // Conta criada dentro do checkout, sem sair da página
  const email = uniqueEmail("compra");
  await page.getByLabel("Nome").fill("Rita Compradora");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta e continuar" }).click();
  await expect(page).toHaveURL("/clientzone/checkout");
  await expect(page.getByText("Comprando como Rita Compradora")).toBeVisible();
  const summary = page.getByRole("complementary", { name: "Resumo do pedido" });
  await expect(summary).toContainText(`2 × ${product.name}`);

  await fillAddress(page);
  await expect(page.getByRole("radio", { name: /Pix/ })).toBeChecked();
  await expectNoSeriousA11yViolations(page);
  const total = await summary.locator(".summary-total dd").textContent();
  await page.getByRole("button", { name: "Finalizar compra" }).click();

  await expect(page).toHaveURL(/\/clientzone\/conta\/pedidos\/[0-9a-f-]{36}$/);
  const orderUrl = new URL(page.url()).pathname;
  await expect(
    page.getByRole("heading", { name: /^Pedido #\d+$/ }),
  ).toBeVisible();
  await expect(page.getByRole("img", { name: "QR Code do Pix" })).toBeVisible();
  await expect(page.getByLabel("Pix copia e cola")).toHaveValue(/^000201/);
  await expect(
    page.getByRole("complementary", { name: "Resumo do pedido" }),
  ).toContainText(total!);
  // O worker gera a cobrança → aguardando pagamento
  await expect(status(page)).toHaveText("Aguardando pagamento", {
    timeout: 15_000,
  });
  await expectNoSeriousA11yViolations(page);

  await page
    .getByRole("button", { name: "Simular Pix pago (ambiente de teste)" })
    .click();
  await expect(status(page)).toHaveText("Pagamento confirmado", {
    timeout: 20_000,
  });
  await expect(
    page.getByRole("listitem").filter({ hasText: "Pagamento confirmado" }),
  ).toHaveAttribute("aria-current", "step");
  await expect(page.getByRole("img", { name: "QR Code do Pix" })).toHaveCount(
    0,
  );
  await expect
    .poll(() => emailsSentTo(email), { timeout: 15_000 })
    .toEqual(
      expect.arrayContaining(["pedido_aguardando_pagamento", "pedido_pago"]),
    );

  // Carrinho esvaziado; o pedido aparece na conta
  await expect(
    page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Carrinho", exact: true }),
  ).toBeVisible();
  await page.goto("/clientzone/conta/pedidos");
  await expect(
    page.getByRole("row", { name: /Pagamento confirmado/ }),
  ).toContainText(total!);

  // Outro cliente não vê o pedido (IDOR) e quem não entrou vai para o login
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/entrar");
  await page.goto(orderUrl);
  await expect(page).toHaveURL(/\/entrar\?proximo=/);
  await signUp(page, "Outro Cliente", uniqueEmail("outro"));
  expect((await page.goto(orderUrl))?.status()).toBe(404);
});

test("cartão de crédito recusado explica o motivo e o débito aprova", async ({
  page,
}) => {
  await signUp(page, "Caio Cartão", uniqueEmail("cartao"));
  await addToCart(page, "1");
  await page.goto("/clientzone/checkout");
  await fillAddress(page);
  await page.getByRole("radio", { name: /Cartão de crédito/ }).check();
  await page.getByRole("button", { name: "Finalizar compra" }).click();
  await expect(page).toHaveURL(/\/clientzone\/conta\/pedidos\//);

  await page.getByLabel("Cartão de teste").selectOption("simulado-recusado");
  await page.getByRole("button", { name: "Pagar com cartão de teste" }).click();
  await expect(page.getByRole("main").getByRole("alert").first()).toContainText(
    "Cartão sem limite suficiente",
  );
  await page.getByLabel("Tipo").selectOption("debit_card");
  await page.getByLabel("Cartão de teste").selectOption("simulado-aprovado");
  await page.getByRole("button", { name: "Pagar com cartão de teste" }).click();
  await expect(status(page)).toHaveText("Pagamento confirmado", {
    timeout: 20_000,
  });
});
