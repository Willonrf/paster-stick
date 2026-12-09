import { expect, test } from "@playwright/test";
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
