import { expect, test } from "./support/test";
import { signUp, uniqueEmail } from "./support/accounts";
import { configureShipping } from "./support/db";
import { addToCart, expectNoSeriousA11yViolations } from "./support/shop";

test.beforeAll(configureShipping);

test("cliente guarda endereços na conta e entrega num deles no checkout", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await signUp(page, "Nina Adesiva", uniqueEmail("enderecos"));
  await page.getByRole("link", { name: "Gerenciar endereços" }).click();
  await expect(page).toHaveURL("/conta/enderecos");
  await expectNoSeriousA11yViolations(page);

  // Primeiro endereço: o CEP preenche rua, bairro e cidade
  await page.getByLabel("CEP").fill("01310-100");
  await page.getByRole("button", { name: "Buscar CEP" }).click();
  await expect(page.getByLabel("Rua")).toHaveValue("Avenida Paulista");
  await expect(page.getByLabel("Quem recebe")).toHaveValue("Nina Adesiva");
  await page.getByLabel("Apelido (opcional)").fill("Casa");
  await page.getByLabel("Número").fill("1000");
  await page.getByLabel("Complemento (opcional)").fill("ap 12");
  await page.getByRole("button", { name: "Guardar endereço" }).click();
  await expect(page).toHaveURL("/conta/enderecos?salvo=1");
  await expect(page.getByRole("status")).toHaveText("Endereço guardado.");
  const addresses = page
    .getByRole("list", { name: "Endereços guardados" })
    .getByRole("listitem");
  await expect(addresses).toHaveCount(1);
  await expect(addresses.first()).toContainText("Padrão");
  await expect(addresses.first()).toContainText(
    "Avenida Paulista, 1000, ap 12",
  );

  // CEP sem cadastro: preenche à mão
  await page.getByLabel("CEP").fill("96020-360");
  await page.getByRole("button", { name: "Buscar CEP" }).click();
  await expect(page.getByText("Não encontramos o endereço")).toBeVisible();
  await page.getByLabel("Rua").fill("Rua XV de Novembro");
  await page.getByLabel("Número").fill("50");
  await page.getByLabel("Bairro").fill("Centro");
  await page.getByLabel("Cidade").fill("Pelotas");
  await page.getByLabel("UF").selectOption("RS");
  await page.getByRole("button", { name: "Guardar endereço" }).click();
  await expect(addresses).toHaveCount(2);
  await expectNoSeriousA11yViolations(page);

  // O segundo vira o padrão e sobe para o topo
  await page
    .getByRole("button", { name: "Tornar padrão: Nina Adesiva" })
    .click();
  await expect(addresses.first()).toContainText("Rua XV de Novembro");
  await expect(addresses.first()).toContainText("Padrão");

  // Editar o apelido
  await page.getByRole("link", { name: "Editar Casa" }).click();
  await expect(
    page.getByRole("heading", { name: "Editar endereço" }),
  ).toBeVisible();
  await expect(page.getByLabel("Número")).toHaveValue("1000");
  await page.getByLabel("Apelido (opcional)").fill("Apartamento");
  await page.getByRole("button", { name: "Guardar endereço" }).click();
  await expect(addresses.nth(1)).toContainText("Apartamento");

  // Checkout: um clique entrega no endereço guardado, com o frete
  await addToCart(page, "2");
  await page.goto("/checkout");
  await page
    .getByRole("button", { name: /^Entregar aqui\s?: Avenida Paulista, 1000/ })
    .click();
  await expect(page.getByLabel("Rua")).toHaveValue("Avenida Paulista");
  await expect(page.getByLabel("Número")).toHaveValue("1000");
  await expect(page.getByLabel("Complemento (opcional)")).toHaveValue("ap 12");
  await expect(page.getByRole("radio", { name: /PAC/ })).toBeChecked();
  await expect(
    page.getByLabel("Guardar este endereço na minha conta"),
  ).toHaveCount(0);
  await expectNoSeriousA11yViolations(page);

  // Endereço novo digitado no checkout: pode ser guardado junto com o pedido
  await page.getByLabel("CEP", { exact: true }).fill("01310-100");
  await page.getByRole("button", { name: "Buscar CEP" }).click();
  // O formulário se refaz sem o endereço escolhido: espera a opção de guardar
  const save = page.getByLabel("Guardar este endereço na minha conta");
  await expect(save).toBeVisible();
  await expect(page.getByLabel("Número")).toHaveValue("");
  await page.getByLabel("Número").fill("2000");
  await page.getByLabel("CPF").fill("529.982.247-25");
  await page.getByLabel("Celular").fill("(11) 91234-5678");
  await save.check();
  await page.getByRole("button", { name: "Finalizar compra" }).click();
  await expect(page).toHaveURL(/\/conta\/pedidos\/[0-9a-f-]{36}$/, {
    timeout: 15_000,
  });
  await page.goto("/conta/enderecos");
  await expect(addresses).toHaveCount(3);
  // O padrão primeiro, depois o mais novo
  await expect(addresses.nth(1)).toContainText("Avenida Paulista, 2000");

  // Apagar
  await page.getByRole("button", { name: "Apagar Apartamento" }).click();
  await expect(addresses).toHaveCount(2);
});
