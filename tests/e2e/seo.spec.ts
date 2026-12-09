import { expect, test } from "@playwright/test";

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
  for (const path of ["/adesivos", "/artistas", "/manifesto"]) {
    expect(xml).toContain(`${path}</loc>`);
  }
  expect(xml).not.toContain("/conta");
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
