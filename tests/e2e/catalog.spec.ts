import { expect, test } from "./support/test";
import sharp from "sharp";
import { expectNoSeriousA11yViolations } from "./support/shop";
import { signUp, signUpStaff, uniqueEmail } from "./support/accounts";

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
  // a arte vai no mesmo cadastro (L7); o editor enquadra no formato escolhido
  await expect(page.getByLabel("Imagem (opcional)")).toHaveCount(0);
  await page.getByLabel("Arquivo da arte (opcional)").setInputFiles({
    name: "gato.png",
    mimeType: "image/png",
    buffer: await sharp({
      create: { width: 1600, height: 2000, channels: 3, background: "#6D28D9" },
    })
      .png()
      .toBuffer(),
  });
  await expect(
    page.getByRole("group", { name: "Enquadramento", exact: true }),
  ).toBeVisible();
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
  const art = page.getByRole("region", { name: "Arte e arquivo de impressão" });
  await expect(art).not.toContainText("ainda sem arte");

  // rascunho não aparece na loja
  const search = `/adesivos?busca=${encodeURIComponent(suffix)}`;
  const editUrl = page.url();
  await page.goto(search);
  await expect(page.getByText("0 adesivos encontrados")).toBeVisible();

  // publica depois que o worker gera o arquivo de impressão da arte
  await expect(async () => {
    await page.goto(editUrl);
    await expect(
      art.getByRole("link", { name: "Baixar o arquivo de impressão" }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await page.getByRole("button", { name: "Publicar na loja" }).click();
  await expect(
    page
      .getByRole("main")
      .getByRole("status")
      .filter({ hasText: "Produto publicado: já aparece na loja." }),
  ).toBeVisible();

  // vitrine: novidades, com selo calculado
  await page.goto("/");
  const newest = page.getByRole("list", { name: "Novidades" });
  const card = newest.getByRole("link", { name: new RegExp(name) });
  await expect(card).toBeVisible();
  await expect(card).toContainText("Novo");
  await expect(card).toContainText("R$ 7,90");

  // busca com filtros
  await page.goto(search);
  await expect(page.getByText("1 adesivo encontrado")).toBeVisible();
  // No celular os filtros abrem num painel lateral
  const filtersForm = async () => {
    const open = page.getByRole("link", { name: /^Filtrar e ordenar/ });
    if (await open.isVisible()) {
      await open.click();
      const panel = page.getByRole("dialog", { name: "Filtrar e ordenar" });
      await expect(panel).toBeVisible();
      return panel;
    }
    return page.getByRole("form", { name: "Filtros" });
  };
  let form = await filtersForm();
  await form.getByLabel("Material").selectOption("Holográfico");
  await form.getByLabel("Ordenar por").selectOption("Menor preço");
  await expectNoSeriousA11yViolations(page);
  await form.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/material=HOLOGRAFICO/);
  // "a partir de" considera só a variante holográfica
  await expect(
    page.getByRole("link", { name: new RegExp(name) }),
  ).toContainText("R$ 14,90");
  const applied = page.getByRole("link", {
    name: "Filtrar e ordenar (2 aplicados)",
  });
  if (page.viewportSize()!.width < 900) await expect(applied).toBeVisible();
  else await expect(applied).toBeHidden();
  form = await filtersForm();
  await form.getByLabel("Tamanho").selectOption("12 cm");
  await form.getByRole("button", { name: "Aplicar filtros" }).click();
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

  // página da categoria, pelo breadcrumb do produto
  await page
    .getByRole("navigation", { name: "Navegação estrutural" })
    .getByRole("link", { name: category })
    .click();
  await expect(page).toHaveURL(/\/categorias\/[a-z0-9-]+$/);
  const categoryUrl = page.url();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `Adesivos de ${category}`,
  );
  await expect(
    page.getByRole("link", { name: new RegExp(name) }),
  ).toBeVisible();

  // título e introdução editados no /adm
  await page.goto("/adm/catalogo/categorias");
  await page
    .getByRole("link", { name: `Editar página de ${category}` })
    .click();
  await expectNoSeriousA11yViolations(page);
  await page
    .getByLabel("Título (opcional)")
    .fill(`Adesivos espaciais ${suffix}`);
  await page
    .getByLabel("Introdução")
    .fill(
      "Planetas, foguetes e gatos astronautas.\n\nArte de gente de verdade.",
    );
  await page.getByRole("button", { name: "Salvar página" }).click();
  await expect(page.getByRole("main").getByRole("status")).toContainText(
    "Página da categoria salva.",
  );
  await page.goto(categoryUrl);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    `Adesivos espaciais ${suffix}`,
  );
  await expect(page.getByText("Arte de gente de verdade.")).toBeVisible();
  await expect(page).toHaveTitle(`Adesivos espaciais ${suffix} | Paster Stick`);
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
  // categoria sem adesivo à venda sai da loja
  expect((await page.goto(categoryUrl))?.status()).toBe(404);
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
  await page.goto("/manifesto");
  await page.getByRole("link", { name: "Paster Stick", exact: true }).click();
  await expect(page).toHaveURL("/");
  if (test.info().project.name === "mobile") {
    // no celular a navegação fica no painel do menu
    await page.getByRole("link", { name: "Abrir o menu" }).click();
    const menu = page.getByRole("dialog", { name: "Menu" });
    await expectNoSeriousA11yViolations(page);
    await menu.getByRole("link", { name: "Todos os adesivos" }).click();
    await expect(menu).toBeHidden();
  } else {
    const nav = page.getByRole("navigation", { name: "Principal" });
    await expect(nav.getByRole("link", { name: "Loja" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await nav.getByRole("link", { name: "Adesivos" }).click();
  }
  await expect(
    page.getByRole("heading", { name: "Adesivos", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Entrar ou criar conta" }).click();
  const account = page.getByRole("dialog", { name: "Entrar" });
  await expectNoSeriousA11yViolations(page);
  await account.getByRole("link", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/entrar?proximo=%2Fadesivos");
});

for (const path of ["/", "/adesivos"]) {
  test(`${path} não tem violações sérias de acessibilidade`, async ({
    page,
  }) => {
    await page.goto(path);
    await expectNoSeriousA11yViolations(page);
  });
}

test("filtros da listagem sem JavaScript: o link leva ao formulário da página", async ({
  browser,
}) => {
  const context = await browser.newContext({
    javaScriptEnabled: false,
    viewport: { width: 412, height: 915 },
  });
  const page = await context.newPage();
  await page.goto("/adesivos");
  const form = page.getByRole("form", { name: "Filtros" });
  await expect(form).toBeHidden();
  await page.getByRole("link", { name: "Filtrar e ordenar" }).click();
  await expect(page).toHaveURL(/#filtros$/);
  await expect(form).toBeVisible();
  await form.getByLabel("Ordenar por").selectOption("Menor preço");
  await form.getByRole("button", { name: "Aplicar filtros" }).click();
  await expect(page).toHaveURL(/ordem=/);
  await context.close();
});
