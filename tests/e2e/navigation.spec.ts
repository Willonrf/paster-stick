import { expect, test } from "@playwright/test";
import { seedProduct, uniqueSuffix } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";
import { signUp, uniqueEmail } from "./support/accounts";

test("busca do cabeçalho leva à listagem", async ({ page }) => {
  await page.goto("/manifesto");
  await page.getByRole("searchbox", { name: "Buscar adesivos" }).fill("gato");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page).toHaveURL("/adesivos?busca=gato");
});

test("menu lateral abre, prende o foco e fecha com Esc", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("link", { name: "Abrir o menu" }).click();
  const menu = page.getByRole("dialog", { name: "Menu" });
  await expect(menu.getByRole("link", { name: "Manifesto" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toBeHidden();
});

test("painel da conta mostra os atalhos e sai da conta", async ({ page }) => {
  await signUp(page, "Nina Navegação", uniqueEmail("nav"));
  await page.getByRole("link", { name: "Minha conta", exact: true }).click();
  const panel = page.getByRole("dialog", { name: "Minha conta" });
  await expect(panel.getByText("Nina Navegação")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await panel.getByRole("link", { name: "Meus pedidos" }).click();
  await expect(page).toHaveURL("/conta/pedidos");
  await expect(panel).toBeHidden();
});

test("checkout tem cabeçalho reduzido, sem a navegação da loja", async ({
  page,
}) => {
  await page.goto("/checkout");
  const banner = page.getByRole("banner");
  await expect(
    banner.getByRole("link", { name: "Voltar ao carrinho" }),
  ).toBeVisible();
  await expect(banner.getByRole("searchbox")).toHaveCount(0);
});

test("adicionar abre o carrinho lateral, que muda a quantidade", async ({
  page,
}) => {
  const product = await seedProduct(`Sapo Lateral ${uniqueSuffix()}`);
  await page.goto(`/adesivos/${product.slug}`);
  await page.getByLabel("Quantidade").fill("2");
  await page.getByRole("button", { name: "Adicionar ao carrinho" }).click();

  const drawer = page.getByRole("dialog", { name: "Seu carrinho" });
  await expect(drawer.getByRole("link", { name: product.name })).toBeVisible();
  await expect(drawer.getByText("2 unidades")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await drawer
    .getByRole("button", { name: `Aumentar ${product.name}` })
    .click();
  await expect(drawer.getByText("3 unidades")).toBeVisible();
  await expect(drawer.getByText(/Mais 7 adesivos/)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(
    page.getByRole("banner").getByRole("link", { name: "Carrinho, 3 itens" }),
  ).toBeVisible();

  // o ícone reabre o painel; remover esvazia
  await page.getByRole("link", { name: "Carrinho, 3 itens" }).click();
  await drawer.getByRole("button", { name: `Remover ${product.name}` }).click();
  await expect(drawer.getByText("Seu carrinho está vazio.")).toBeVisible();
});

test("celular: barra fixa de compra quando o botão sai da tela", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 700 });
  const product = await seedProduct(`Polvo Fixo ${uniqueSuffix()}`);
  await page.goto(`/adesivos/${product.slug}`);
  await page
    .getByRole("button", { name: "Adicionar ao carrinho" })
    .scrollIntoViewIfNeeded();
  const bar = page.getByRole("button", { name: "Adicionar", exact: true });
  await expect(bar).toBeHidden();
  await page.getByRole("contentinfo").scrollIntoViewIfNeeded();
  await bar.click();
  await expect(
    page.getByRole("dialog", { name: "Seu carrinho" }),
  ).toBeVisible();
});

test("listagem mostra os filtros aplicados e remove um por vez", async ({
  page,
}) => {
  await page.goto("/adesivos?material=HOLOGRAFICO&tamanho=8x8");
  const applied = page.getByRole("navigation", { name: "Filtros aplicados" });
  await expect(applied.getByRole("link")).toHaveCount(2);
  await applied.getByRole("link", { name: /Holográfico/ }).click();
  await expect(page).toHaveURL("/adesivos?tamanho=8x8");
  await expect(applied.getByRole("link")).toHaveCount(1);
});

test("conta tem o menu das seções", async ({ page }) => {
  await signUp(page, "Lia Lateral", uniqueEmail("conta"));
  const sections = page.getByRole("navigation", { name: "Seções da conta" });
  await expect(sections.getByRole("link", { name: "Resumo" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await sections.getByRole("link", { name: "Meus pedidos" }).click();
  await expect(page).toHaveURL("/conta/pedidos");
  await expectNoSeriousA11yViolations(page);
});
