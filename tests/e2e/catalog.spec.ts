import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signUp, signUpStaff, uniqueEmail } from "./support/accounts";

async function expectNoSeriousA11yViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const serious = violations.filter((v) =>
    ["serious", "critical"].includes(v.impact ?? ""),
  );
  expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
}

test("produto cadastrado no /adm aparece na vitrine e na busca com filtros", async ({
  page,
}) => {
  const suffix = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`;
  const category = `Espaço ${suffix}`;
  const name = `Gato Astronauta ${suffix}`;

  await signUpStaff(page, "Bia Catálogo", ["ADMIN"]);
  await page.getByRole("link", { name: "Catálogo" }).click();
  await expect(page.getByRole("heading", { name: "Produtos" })).toBeVisible();

  // categoria
  await page.getByRole("link", { name: "Categorias" }).click();
  await page.getByLabel("Nome").fill(category);
  await page.getByRole("button", { name: "Criar categoria" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "criada",
  );
  await expectNoSeriousA11yViolations(page);

  // produto com duas variantes
  await page.getByRole("link", { name: "Produtos" }).click();
  await page.getByRole("link", { name: "Novo produto" }).click();
  await expectNoSeriousA11yViolations(page);
  await page.getByLabel("Nome").fill(name);
  await page.getByLabel("Descrição").fill("Um gato flutuando entre planetas.");
  await page.getByLabel("Categoria").selectOption({ label: category });
  await page.getByLabel("Formato").selectOption("Retangular (retrato)");
  await page.getByLabel("Mostrar nos destaques da loja").check();
  await page.getByLabel("Preço 5 cm, Vinil fosco").fill("7,90");
  await page.getByLabel("Preço 8 cm, Holográfico").fill("14,90");
  // erro de validação mantém o que foi digitado
  await page.getByLabel("Preço 12 cm, Vinil brilho").fill("abc");
  await page.getByRole("button", { name: "Criar produto" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Preço inválido em 12 cm, Vinil brilho",
  );
  await expect(page.getByLabel("Nome")).toHaveValue(name);
  await expect(page.getByLabel("Formato")).toHaveValue("RETANGULAR_RETRATO");
  await page.getByLabel("Preço 12 cm, Vinil brilho").fill("");
  await page.getByRole("button", { name: "Criar produto" }).click();

  await expect(page).toHaveURL(/\/adm\/catalogo\/[0-9a-f-]+\?criado=1$/);
  await expect(page.getByText("Produto criado como rascunho.")).toBeVisible();

  // rascunho não aparece na loja
  const search = `/clientzone/produtos?busca=${encodeURIComponent(suffix)}`;
  const editUrl = page.url();
  await page.goto(search);
  await expect(page.getByText("0 adesivos encontrados")).toBeVisible();

  await page.goto(editUrl);
  await page.getByRole("button", { name: "Publicar na loja" }).click();
  await expect(
    page
      .getByRole("main")
      .getByRole("status")
      .filter({ hasText: "Produto publicado: já aparece na loja." }),
  ).toBeVisible();

  // vitrine: novidades, com selo calculado
  await page.goto("/clientzone");
  const newest = page.getByRole("list", { name: "Novidades" });
  const card = newest.getByRole("link", { name: new RegExp(name) });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Novo");
  await expect(card).toContainText("R$ 7,90");

  // busca com filtros
  await page.goto(search);
  await expect(page.getByText("1 adesivo encontrado")).toBeVisible();
  await page.getByLabel("Material").selectOption("Holográfico");
  await page.getByLabel("Ordenar por").selectOption("Menor preço");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/material=HOLOGRAFICO/);
  // "a partir de" considera só a variante holográfica
  await expect(
    page.getByRole("link", { name: new RegExp(name) }),
  ).toContainText("R$ 14,90");
  await page.getByLabel("Tamanho").selectOption("12 cm");
  await page.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(
    page.getByText("Nenhum adesivo com esses filtros."),
  ).toBeVisible();

  // página do produto, com SEO
  await page.goto(search);
  await page.getByRole("link", { name: new RegExp(name) }).click();
  await expect(page).toHaveTitle(`${name} | Paster Stick`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  const prices = page.getByRole("table", {
    name: "Tamanhos, materiais e preços",
  });
  await expect(prices.getByRole("row")).toHaveCount(3);
  // retangular em retrato: o tamanho é o lado maior
  await expect(prices).toContainText("6 × 8 cmHolográficoR$ 14,90");
  await expect(prices).toContainText("3,75 × 5 cmVinil foscoR$ 7,90");
  await expect(
    page.getByText(/Produção em (até \d+ dias úteis|1 dia útil)/),
  ).toBeVisible();
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(
    1,
  );
  await expectNoSeriousA11yViolations(page);

  // despublicar tira da loja
  await page.goto(editUrl);
  await page.getByRole("button", { name: "Despublicar" }).click();
  await expect(
    page
      .getByRole("main")
      .getByRole("status")
      .filter({ hasText: "Produto despublicado: saiu da loja." }),
  ).toBeVisible();
  await page.goto(search);
  await expect(page.getByText("0 adesivos encontrados")).toBeVisible();
});

test("catálogo do /adm é só do ADMIN", async ({ page }) => {
  await signUpStaff(page, "Rui Operador", ["OPERADOR_PRODUCAO"]);
  await expect(page.getByRole("link", { name: "Catálogo" })).toHaveCount(0);
  await page.goto("/adm/catalogo/novo");
  await expect(
    page.getByRole("heading", {
      name: "Esta área não está disponível para a sua conta.",
    }),
  ).toBeVisible();
});

test("cliente não acessa o catálogo do /adm", async ({ page }) => {
  await signUp(page, "Lia Cliente", uniqueEmail("cliente"));
  const response = await page.goto("/adm/catalogo");
  expect(response?.status()).toBe(403);
});

test("cabeçalho da loja: navegação e entrada para quem não tem conta", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Ver a loja" }).click();
  await expect(page).toHaveURL("/clientzone");
  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav.getByRole("link", { name: "Loja" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await nav.getByRole("link", { name: "Adesivos" }).click();
  await expect(page.getByRole("heading", { name: "Adesivos" })).toBeVisible();
  await page.getByRole("link", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/entrar?proximo=%2Fclientzone");
});

for (const path of ["/clientzone", "/clientzone/produtos"]) {
  test(`${path} não tem violações sérias de acessibilidade`, async ({
    page,
  }) => {
    await page.goto(path);
    await expectNoSeriousA11yViolations(page);
  });
}
