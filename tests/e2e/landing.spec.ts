import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("manifesto leva o artista ao cadastro", async ({ page }) => {
  await page.goto("/manifesto");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "o que é humano vale ainda mais",
  );
  await page.getByRole("link", { name: "Quero vender minha arte" }).click();
  await expect(page).toHaveURL("/cadastro");
});

test("a home é a loja e leva ao manifesto", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Adesivos de artistas independentes",
  );
  await page.getByRole("link", { name: "Quero vender minha arte" }).click();
  await expect(page).toHaveURL("/manifesto#para-artistas");
});

test("endereços antigos da loja redirecionam para os novos", async ({
  page,
}) => {
  const response = await page.goto("/clientzone/produtos?ordem=preco");
  expect(response?.request().redirectedFrom()?.url()).toContain(
    "/clientzone/produtos",
  );
  await expect(page).toHaveURL("/adesivos?ordem=preco");
  await page.goto("/clientzone/politicas/trocas");
  await expect(page).toHaveURL("/politicas/trocas");
  await page.goto("/clientzone");
  await expect(page).toHaveURL("/");
});

test("/manifesto não tem violações sérias de acessibilidade", async ({
  page,
}) => {
  await page.goto("/manifesto");
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
});
