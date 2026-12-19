import { expect, test } from "./support/test";
import { PASSWORD, signOut, signUp, uniqueEmail } from "./support/accounts";
import { configureShipping, emailsSentTo } from "./support/db";
import {
  addToCart,
  expectNoSeriousA11yViolations,
  fillAddress,
  orderStatus as status,
} from "./support/shop";

test.beforeAll(configureShipping);

test("cliente compra com Pix simulado, cria a conta no checkout e recebe a confirmação", async ({
  page,
}) => {
  test.setTimeout(45_000);
  const product = await addToCart(page, "2");
  await page.goto("/carrinho");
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
  await expect(page).toHaveURL("/checkout");
  await expect(page.getByText("Comprando como Rita Compradora")).toBeVisible();
  const summary = page.getByRole("complementary", { name: "Resumo do pedido" });
  await expect(summary).toContainText(`2 × ${product.name}`);

  await fillAddress(page);
  await expect(page.getByRole("radio", { name: /Pix/ })).toBeChecked();
  await expectNoSeriousA11yViolations(page);
  // Contrato acessível antes da compra (Decreto 7.962/2013, art. 4º)
  await expect(
    page.getByRole("link", { name: "termos de uso e condições de venda" }),
  ).toHaveAttribute("href", "/politicas/termos");
  // CPF com dígito errado: o pedido não é criado
  await page.getByLabel("CPF").fill("529.982.247-24");
  await page.getByRole("button", { name: "Finalizar compra" }).click();
  await expect(page.getByText("Informe um CPF válido")).toBeVisible();
  await page.getByLabel("CPF").fill("529.982.247-25");
  const total = await summary.locator(".summary-total dd").textContent();
  await page.getByRole("button", { name: "Finalizar compra" }).click();

  await expect(page).toHaveURL(/\/conta\/pedidos\/[0-9a-f-]{36}$/);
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
      .getByRole("banner")
      .getByRole("link", { name: "Carrinho", exact: true }),
  ).toBeVisible();
  await page.goto("/conta/pedidos");
  await expect(
    page.getByRole("row", { name: /Pagamento confirmado/ }),
  ).toContainText(total!);

  // Na próxima compra, CPF e celular já vêm preenchidos
  await addToCart(page, "1", product);
  await page.goto("/checkout");
  await page.getByLabel("CEP", { exact: true }).fill("01310-100");
  await page.getByRole("button", { name: "Buscar CEP" }).click();
  await expect(page.getByLabel("CPF")).toHaveValue("529.982.247-25");
  await expect(page.getByLabel("Celular")).toHaveValue("(11) 91234-5678");
  // o checkout tem cabeçalho reduzido, sem o menu da conta
  await page.goto("/conta/pedidos");

  // Outro cliente não vê o pedido (IDOR) e quem não entrou vai para o login
  await signOut(page);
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
  await page.goto("/checkout");
  await fillAddress(page);
  await page.getByRole("radio", { name: /Cartão de crédito/ }).check();
  await page.getByRole("button", { name: "Finalizar compra" }).click();
  await expect(page).toHaveURL(/\/conta\/pedidos\//);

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
