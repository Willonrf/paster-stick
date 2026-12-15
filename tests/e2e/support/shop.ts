import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";
import { PASSWORD, uniqueEmail } from "./accounts";
import { seedProduct, uniqueSuffix } from "./db";

export async function expectNoSeriousA11yViolations(page: Page) {
  // Depois de uma Server Action o Next.js reenvia os metadados: espera o
  // <title> voltar, senão o axe às vezes pega o documento sem título
  await expect(page).toHaveTitle(/\S/);
  // O <head> ainda pode ser trocado durante a análise (navegação no
  // cliente): o título ausente sozinho é repetido; o resto falha na hora
  for (let attempt = 1; ; attempt++) {
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    const onlyTitle =
      serious.length > 0 && serious.every((v) => v.id === "document-title");
    if (onlyTitle && attempt < 3) {
      await expect(page).toHaveTitle(/\S/);
      continue;
    }
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
    return;
  }
}

/** Situação do pedido na página do cliente. */
export const orderStatus = (page: Page) =>
  page.getByRole("main").locator(".badge");

export async function addToCart(
  page: Page,
  quantity: string,
  seeded?: { slug: string; name: string },
) {
  const product =
    seeded ?? (await seedProduct(`Pastel Voador ${uniqueSuffix()}`));
  await page.goto(`/adesivos/${product.slug}`);
  await page.getByLabel("Quantidade").fill(quantity);
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();
  await expect(page.getByText("Adicionado ao carrinho.")).toBeVisible();
  // o carrinho lateral abre sozinho; fecha para seguir na página
  await expect(
    page.getByRole("dialog", { name: "Seu carrinho" }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  return product;
}

/** Endereço pelo CEP (tabela local no E2E) e número. */
export async function fillAddress(page: Page) {
  await page.getByLabel("CEP", { exact: true }).fill("01310-100");
  await page.getByRole("button", { name: "Buscar CEP" }).click();
  await expect(page.getByLabel("Rua")).toHaveValue("Avenida Paulista");
  await expect(page.getByLabel("Bairro")).toHaveValue("Bela Vista");
  await expect(page.getByLabel("Cidade")).toHaveValue("São Paulo");
  await expect(page.getByLabel("UF")).toHaveValue("SP");
  await expect(page.getByRole("radio", { name: /PAC/ })).toBeChecked();
  await page.getByLabel("Número").fill("1000");
  await page.getByLabel("CPF").fill("529.982.247-25");
  await page.getByLabel("Celular").fill("(11) 91234-5678");
}

/**
 * Compra pela tela com conta nova e Pix simulado, até o pedido ficar PAGO.
 * Devolve o e-mail do cliente, o número e o caminho do pedido.
 */
export async function buyWithPix(
  page: Page,
  name = "Cliente Teste",
  product?: { slug: string; name: string },
) {
  await addToCart(page, "2", product);
  await page.goto("/checkout");
  const email = uniqueEmail("compra");
  await page.getByLabel("Nome").fill(name);
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta e continuar" }).click();
  await expect(page.getByText(`Comprando como ${name}`)).toBeVisible();
  await fillAddress(page);
  await page.getByRole("button", { name: "Finalizar compra" }).click();
  // Cria o pedido e a cobrança Pix antes de redirecionar
  await expect(page).toHaveURL(/\/conta\/pedidos\/[0-9a-f-]{36}$/, {
    timeout: 15_000,
  });
  const heading = await page
    .getByRole("heading", { name: /^Pedido #\d+$/ })
    .textContent();
  await page
    .getByRole("button", { name: "Simular Pix pago (ambiente de teste)" })
    .click();
  await expect(orderStatus(page)).toHaveText("Pagamento confirmado", {
    timeout: 20_000,
  });
  return {
    email,
    number: heading!.replace("Pedido ", ""),
    path: new URL(page.url()).pathname,
  };
}

/** Chave de NF-e válida (modelo 55, dígito verificador) para o número dado. */
export function accessKey(number: number) {
  const first43 = `43261212345678000195550010${String(number).padStart(8, "0")}112345678`;
  let sum = 0;
  for (let i = 0; i < 43; i++) {
    sum += Number(first43[i]) * (2 + ((42 - i) % 8));
  }
  const rest = sum % 11;
  return first43 + (rest < 2 ? 0 : 11 - rest);
}
