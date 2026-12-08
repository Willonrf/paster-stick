import { expect, test, type Page } from "@playwright/test";
import { setRoles, signUp, uniqueEmail } from "./support/accounts";
import { emailsSentTo, withDb } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";
import { pngHeader } from "../support/files";

const svg = (size: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 4}" fill="#6D28D9"/></svg>`,
  );

/** Artista com o cadastro feito, pronto para enviar artes. */
async function readyArtist(page: Page, name: string) {
  const email = uniqueEmail("artista");
  await signUp(page, name, email);
  await setRoles(email, ["CLIENTE", "ARTISTA"]);
  await page.goto("/creatorzone/cadastro");
  await page.getByLabel("CPF ou CNPJ").fill("529.982.247-25");
  await page.getByLabel("Tipo da chave Pix").selectOption({ label: "E-mail" });
  await page.getByLabel("Chave Pix", { exact: true }).fill(email);
  await page.getByLabel(/Li e aceito o termo/).check();
  await page.getByRole("button", { name: "Concluir cadastro" }).click();
  await expect(page).toHaveURL("/creatorzone");
  return email;
}

test("artista envia a arte, acompanha a curadoria e reenvia após ajustes", async ({
  page,
  browser,
}) => {
  const email = await readyArtist(page, "Rui Aquarela");
  await page.getByRole("link", { name: "Minhas artes" }).first().click();
  await expect(page).toHaveURL("/creatorzone/artes");
  await expect(page.getByText("Nenhuma arte enviada ainda.")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  await page.getByRole("link", { name: "Enviar arte" }).click();
  await expect(
    page.getByRole("heading", { name: "Enviar arte" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  const title = `Lua cheia ${Date.now()}`;
  await page.getByLabel("Título da arte").fill(title);
  await page.getByLabel("Formato do adesivo").selectOption("Redondo");
  await expect(page.getByText(/Redondo: arte de 124 × 124 mm/)).toBeVisible();

  // Fora da proporção do formato: recusada pelo conteúdo, com a medida certa
  await page.getByLabel("Arquivo da arte").setInputFiles({
    name: "lua.png",
    mimeType: "image/png",
    buffer: Buffer.from(pngHeader(2000, 1500, 2048)),
  });
  await page.getByLabel(/Li e aceito a licença/).check();
  await page.getByLabel(/Declaro que criei esta arte/).check();
  await page.getByRole("button", { name: "Enviar arte" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "proporção do formato Redondo",
  );

  // Sem a declaração de autoria humana não vai
  await page.getByLabel("Arquivo da arte").setInputFiles({
    name: "lua.svg",
    mimeType: "image/svg+xml",
    buffer: svg(124),
  });
  await page.getByLabel(/Declaro que criei esta arte/).uncheck();
  await page.getByRole("button", { name: "Enviar arte" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "autoria humana",
  );

  await page.getByLabel(/Declaro que criei esta arte/).check();
  await page.getByRole("button", { name: "Enviar arte" }).click();
  await expect(page).toHaveURL(
    /\/creatorzone\/artes\/[0-9a-f-]{36}\?enviada=1$/,
  );
  const artworkUrl = page.url().replace(/\?.*$/, "");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByText("Arte enviada para a curadoria.")).toBeVisible();
  await expect(page.locator(".page-head .status")).toHaveText("Enviada");
  await expect(
    page.getByRole("img", { name: `Arte “${title}”` }),
  ).toBeVisible();
  await expect(page.getByText(/Versão 1 · SVG/)).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await expect
    .poll(() => emailsSentTo(email), { timeout: 15_000 })
    .toContain("arte_enviada");

  await page.getByRole("link", { name: "← Minhas artes" }).click();
  const item = page.getByRole("listitem").filter({ hasText: title });
  await expect(item).toContainText("Enviada");
  await expect(item).toContainText("Redondo");

  // Outra pessoa não vê a arte (IDOR)
  const other = await browser.newPage();
  await readyArtist(other, "Outra Artista");
  expect((await other.goto(artworkUrl))?.status()).toBe(404);
  await other.close();

  // A curadoria pede ajustes (tela do /adm chega no próximo item)
  const id = artworkUrl.split("/").pop();
  await withDb(async (db) => {
    await db.query(
      `UPDATE artworks SET status = 'AJUSTES_SOLICITADOS', version = version + 1 WHERE id = $1`,
      [id],
    );
    await db.query(
      `INSERT INTO artwork_status_history (artwork_id, from_status, to_status, comment, at) VALUES ($1, 'EM_REVISAO', 'AJUSTES_SOLICITADOS', 'Engrosse o contorno da lua.', now())`,
      [id],
    );
  });
  await page.reload();
  await expect(item).toContainText("Ajustes solicitados");
  await expect(item).toContainText("Engrosse o contorno da lua.");
  await item.getByRole("link", { name: title }).click();
  await expect(
    page.getByRole("heading", { name: "Reenviar com os ajustes" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByLabel("Nova versão do arquivo").setInputFiles({
    name: "lua-v2.svg",
    mimeType: "image/svg+xml",
    buffer: svg(248),
  });
  await page.getByLabel(/Li e aceito a licença/).check();
  await page.getByLabel(/Declaro que criei esta arte/).check();
  await page.getByRole("button", { name: "Reenviar arte" }).click();
  await expect(page).toHaveURL(/\?reenviada=1$/);
  await expect(page.locator(".page-head .status")).toHaveText("Em revisão");
  await expect(page.getByText(/Versão 2 · SVG/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Reenviar com os ajustes" }),
  ).toBeHidden();
  await expect
    .poll(() => emailsSentTo(email), { timeout: 15_000 })
    .toContain("arte_em_revisao");
});
