import { expect, test } from "./support/test";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("robots.txt fecha as áreas privadas e aponta o sitemap", async ({
  request,
}) => {
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /adm");
  expect(robots).toContain("Disallow: /checkout");
  expect(robots).toMatch(/Sitemap: http.+\/sitemap\.xml/);
});

test("sitemap lista as páginas públicas da loja", async ({ request }) => {
  const response = await request.get("/sitemap.xml");
  expect(response.ok()).toBe(true);
  const xml = await response.text();
  for (const path of [
    "/adesivos",
    "/artistas",
    "/manifesto",
    "/materiais/holografico",
    "/ajuda/contato",
  ]) {
    expect(xml).toContain(`${path}</loc>`);
  }
  // A área logada fica fora (/ajuda/contato é pública)
  expect(xml).not.toMatch(/\/conta[/<]/);
});

test("home traz dados estruturados, canonical e imagem de compartilhamento", async ({
  page,
}) => {
  await page.goto("/");
  const ld = await page
    .locator('script[type="application/ld+json"]')
    .first()
    .textContent();
  expect(JSON.parse(ld!)).toEqual(
    expect.arrayContaining([expect.objectContaining({ "@type": "WebSite" })]),
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /^https?:\/\/[^/]+\/?$/,
  );
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
    "content",
    /opengraph-image/,
  );
});

test("listagem com filtro fica fora do índice", async ({ page }) => {
  await page.goto("/adesivos?material=HOLOGRAFICO");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
    "content",
    /noindex/,
  );
  await page.goto("/adesivos?ordem=menor-preco");
  await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/adesivos$/,
  );
});

test("páginas por material são indexáveis e linkadas no rodapé", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Materiais" })
    .getByRole("link", { name: "Adesivos holográficos" })
    .click();
  await expect(page).toHaveURL("/materiais/holografico");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Adesivos holográficos",
  );
  await expect(page).toHaveTitle("Adesivos holográficos | Paster Stick");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    /\/materiais\/holografico$/,
  );
  expect((await page.goto("/materiais/papel"))?.status()).toBe(404);
});

test("ajuda traz o guia e as perguntas frequentes com FAQPage", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("link", { name: "Ajuda e perguntas frequentes" })
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Como aplicar e cuidar do seu adesivo",
  );
  await page.getByText("Posso desistir da compra?").click();
  await expect(page.getByText(/7 dias para desistir/)).toBeVisible();
  const ld = JSON.parse(
    (await page.locator('script[type="application/ld+json"]').textContent())!,
  );
  expect(ld["@type"]).toBe("FAQPage");
  await expectNoSeriousA11yViolations(page);
});

test("feed do Google Merchant responde em XML", async ({ request }) => {
  const response = await request.get("/feed/google.xml");
  expect(response.headers()["content-type"]).toContain("application/xml");
  const xml = await response.text();
  expect(xml).toContain('xmlns:g="http://base.google.com/ns/1.0"');
});
