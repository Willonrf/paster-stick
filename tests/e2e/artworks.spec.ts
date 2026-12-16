import sharp from "sharp";
import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { readyArtist, signUpStaff } from "./support/accounts";
import { emailsSentTo } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";
import { pngHeader } from "../support/files";

const svg = (size: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 4}" fill="#6D28D9"/></svg>`,
  );

test("submissão → curadoria → publicação: a arte chega à vitrine e à página do artista", async ({
  page,
  browser,
}) => {
  // Fluxo inteiro: envio → ajustes → aprovação → produto → loja
  test.slow();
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

  // Foto fora da proporção: o editor enquadra e mostra a resolução do recorte
  await page.getByLabel("Arquivo da arte").setInputFiles({
    name: "lua.png",
    mimeType: "image/png",
    buffer: Buffer.from(pngHeader(2000, 1500, 2048)),
  });
  const editor = page.getByRole("group", {
    name: "Enquadramento",
    exact: true,
  });
  await expect(editor.getByRole("status")).toHaveText(
    "Resolução no adesivo de 12 cm: 307 dpi.",
  );
  // antes dos cliques: botão em transição de hover engana o contraste
  await expectNoSeriousA11yViolations(page);
  await editor.getByRole("button", { name: "Aproximar" }).click();
  await expect(editor.getByRole("status")).toContainText(
    "245 dpi (mínimo 300)",
  );
  await editor.getByRole("button", { name: "Girar 90°" }).click();
  await expect(editor.getByRole("status")).toContainText("Girada 90°");

  // Imagem pequena demais: recusada pelo conteúdo, com a medida certa
  await page.getByLabel("Arquivo da arte").setInputFiles({
    name: "lua.png",
    mimeType: "image/png",
    buffer: Buffer.from(pngHeader(1000, 800, 2048)),
  });
  await expect(editor.getByRole("status")).toContainText("163 dpi");
  await page.getByLabel(/Li e aceito a licença/).check();
  await page.getByLabel(/Declaro que criei esta arte/).check();
  await page.getByRole("button", { name: "Enviar arte" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Resolução baixa no recorte: 163 dpi",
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
  const other = await (await browser.newContext()).newPage();
  await readyArtist(other, "Outra Artista");
  expect((await other.goto(artworkUrl))?.status()).toBe(404);
  await other.close();

  // A curadoria assume a revisão e pede ajustes pelo /adm
  const id = artworkUrl.split("/").pop()!;
  const curator = await (await browser.newContext()).newPage();
  await signUpStaff(curator, "Cura Dora", ["ADMIN"]);
  await curator.getByRole("link", { name: "Curadoria" }).click();
  await expect(curator).toHaveURL("/adm/curadoria");
  const row = curator.getByRole("row").filter({ hasText: title });
  await expect(row).toContainText("Rui Aquarela");
  await expectNoSeriousA11yViolations(curator);
  await row.getByRole("link", { name: title }).click();
  await expect(curator).toHaveURL(`/adm/curadoria/${id}`);
  await expect(
    curator.getByText("Arte-mestre esperada: 1465 × 1465 px"),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(curator);
  await confirm(curator, "Iniciar revisão");
  await expect(curator.getByText("Revisão iniciada.")).toBeVisible();
  await expect(curator.locator(".page-head .status")).toHaveText("Em revisão");
  await expectNoSeriousA11yViolations(curator);
  await curator
    .getByLabel("O que precisa mudar")
    .fill("Engrosse o contorno da lua.");
  await confirm(curator, "Pedir ajustes");
  await expect(curator.getByText("Ajustes pedidos.")).toBeVisible();
  await expect(curator.locator(".page-head .status")).toHaveText(
    "Ajustes solicitados",
  );
  await expect
    .poll(() => emailsSentTo(email), { timeout: 15_000 })
    .toContain("arte_ajustes_solicitados");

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

  // Aprovação: checklist completo e preço das variantes vendidas
  await curator.goto(`/adm/curadoria/${id}`);
  await expect(curator.getByText(/Versão 2 · SVG/)).toBeVisible();
  await curator.getByLabel("Preço ⌀ 8 cm, Vinil brilho").fill("11,90");
  await curator.getByLabel("Preço ⌀ 12 cm, Holográfico").fill("24,90");
  await confirm(curator, "Aprovar arte");
  await expect(curator.getByRole("main").getByRole("alert")).toContainText(
    "Confira todos os itens",
  );
  // O que foi digitado continua lá para corrigir
  await expect(curator.getByLabel("Preço ⌀ 8 cm, Vinil brilho")).toHaveValue(
    "11,90",
  );
  for (const box of await curator.getByRole("checkbox").all())
    await box.check();
  await confirm(curator, "Aprovar arte");
  await expect(curator.getByText("Arte aprovada")).toBeVisible();
  await expect(curator.locator(".page-head .status")).toHaveText("Aprovada");
  const approved = curator.getByRole("region", { name: "Variantes aprovadas" });
  await expect(approved).toContainText("⌀ 8 cm · Vinil brilho · R$ 11,90");
  await expect(approved).toContainText("⌀ 12 cm · Holográfico · R$ 24,90");
  await expectNoSeriousA11yViolations(curator);
  await curator.goto("/adm/curadoria?fila=aprovadas");
  await expect(
    curator.getByRole("row").filter({ hasText: title }),
  ).toContainText("Aprovada");
  await expect
    .poll(() => emailsSentTo(email), { timeout: 15_000 })
    .toContain("arte_aprovada");

  // O worker cria o produto em rascunho ligado ao artista
  await curator.goto(`/adm/curadoria/${id}`);
  const productLink = curator.getByRole("link", { name: "editar e publicar" });
  await expect(async () => {
    await curator.reload();
    await expect(productLink).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await expect(
    curator.getByText("Produto no catálogo (Rascunho)"),
  ).toBeVisible();
  await productLink.click();
  await expect(curator.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(
    curator.getByRole("region", { name: "Arte do artista" }),
  ).toContainText("Rui Aquarela");
  await expect(curator.getByLabel("Preço 8 cm, Vinil brilho")).toHaveValue(
    "11,90",
  );
  await expectNoSeriousA11yViolations(curator);
  await curator.getByRole("button", { name: "Publicar na loja" }).click();
  await expect(curator.locator(".page-head .status")).toHaveText("Publicado");
  await curator.close();

  // A arte acompanha a publicação; o artista chega à loja por "Minhas artes"
  await expect(async () => {
    await page.reload();
    await expect(page.locator(".page-head .status")).toHaveText("Publicada", {
      timeout: 1_000,
    });
  }).toPass({ timeout: 15_000 });
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: "Ver na loja" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  await expect(page.getByText("⌀ 12 cm").first()).toBeVisible();
  // A imagem da loja é a vitrine gerada no worker (com a marca d'água)
  const art = page
    .locator('img[src^="/_next/image?url=%2Fimagens%2Fartes%2F"]')
    .first();
  await expect(art).toBeVisible();
  await expect
    .poll(() => art.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect
    .poll(() => emailsSentTo(email), { timeout: 15_000 })
    .toContain("arte_publicada");

  // Critério da Sprint 6: aparece na vitrine (Novidades) e na busca
  await page.goto("/");
  await expect(
    page.getByRole("list", { name: "Novidades" }).getByRole("link", {
      name: title,
    }),
  ).toBeVisible();
  await page.goto(`/adesivos?busca=${encodeURIComponent(title)}`);
  await page
    .getByRole("list", { name: "Resultados" })
    .getByRole("link", { name: title })
    .first()
    .click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);

  // Artistas Parceiros: do produto para a página do artista
  await page.getByRole("link", { name: "Rui Aquarela", exact: true }).click();
  await expect(page).toHaveURL(/\/artistas\/rui-aquarela/);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Rui Aquarela",
  );
  await expect(
    page.getByRole("list", { name: "Adesivos de Rui Aquarela" }),
  ).toContainText(title);
  await expectNoSeriousA11yViolations(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  const artistUrl = page.url();
  await page.getByRole("link", { name: "Artistas Parceiros" }).click();
  await expect(page).toHaveURL("/artistas");
  const card = page.getByRole("listitem").filter({ hasText: "Rui Aquarela" });
  await expect(card.first()).toContainText("1 adesivo");
  await expectNoSeriousA11yViolations(page);
  expect(new URL(artistUrl).pathname).toMatch(/^\/artistas\//);
  expect((await page.goto("/artistas/ninguem-aqui"))?.status()).toBe(404);
});

test("curadoria rejeita com motivo e é só do ADMIN", async ({
  page,
  browser,
}) => {
  const email = await readyArtist(page, "Ana Nanquim");
  await page.goto("/creatorzone/artes/nova");
  const title = `Gato ${Date.now()}`;
  await page.getByLabel("Título da arte").fill(title);
  await page.getByLabel("Formato do adesivo").selectOption("Redondo");
  await page.getByLabel("Arquivo da arte").setInputFiles({
    name: "gato.svg",
    mimeType: "image/svg+xml",
    buffer: svg(124),
  });
  await page.getByLabel(/Li e aceito a licença/).check();
  await page.getByLabel(/Declaro que criei esta arte/).check();
  await page.getByRole("button", { name: "Enviar arte" }).click();
  await expect(page).toHaveURL(/\?enviada=1$/);
  const id = page.url().replace(/\?.*$/, "").split("/").pop()!;

  // Equipe de produção e o próprio artista não revisam
  const operator = await (await browser.newContext()).newPage();
  await signUpStaff(operator, "Rui Operador", ["OPERADOR_PRODUCAO"]);
  await expect(operator.getByRole("link", { name: "Curadoria" })).toHaveCount(
    0,
  );
  for (const path of ["/adm/curadoria", `/adm/curadoria/${id}`]) {
    await operator.goto(path);
    await expect(
      operator.getByRole("heading", {
        name: "Esta área não está disponível para a sua conta.",
      }),
    ).toBeVisible();
  }
  await operator.close();
  expect((await page.goto(`/adm/curadoria/${id}`))?.status()).toBe(403);

  const curator = await (await browser.newContext()).newPage();
  await signUpStaff(curator, "Cura Dora", ["ADMIN"]);
  expect(
    (
      await curator.goto("/adm/curadoria/00000000-0000-4000-8000-000000000000")
    )?.status(),
  ).toBe(404);
  await curator.goto(`/adm/curadoria/${id}`);
  await confirm(curator, "Iniciar revisão");
  await expect(curator.locator(".page-head .status")).toHaveText("Em revisão");
  await curator
    .getByLabel("Motivo")
    .selectOption({ label: "Suspeita de geração por IA" });
  await curator
    .getByLabel("Explicação ao artista")
    .fill("Traço com artefatos típicos de geração automática.");
  await confirm(curator, "Rejeitar arte");
  await expect(curator.getByText("Arte rejeitada.")).toBeVisible();
  await expect(curator.locator(".page-head .status")).toHaveText("Rejeitada");
  await expect(
    curator.getByRole("button", { name: "Rejeitar arte" }),
  ).toHaveCount(0);
  await curator.close();

  await page.goto(`/creatorzone/artes/${id}`);
  await expect(page.locator(".page-head .status")).toHaveText("Rejeitada");
  await expect(
    page.getByText(
      "Suspeita de geração por IA. Traço com artefatos típicos de geração automática.",
    ),
  ).toBeVisible();
  await expect
    .poll(() => emailsSentTo(email), { timeout: 15_000 })
    .toContain("arte_rejeitada");
});

/** Envia um formulário com confirmação (diálogo) e confirma. */
async function confirm(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar" })
    .click();
}

test("contorno: arte com fundo transparente, corte com borda ajustável", async ({
  page,
}) => {
  await readyArtist(page, "Téo Contorno");
  await page.goto("/creatorzone/artes/nova");
  await page.getByLabel("Título da arte").fill(`Sol ${Date.now()}`);
  await page
    .getByLabel("Formato do adesivo")
    .selectOption("Contorno (corte na forma da arte)");
  await expect(
    page.getByText(/PNG com fundo transparente ou SVG/),
  ).toBeVisible();

  // PNG sem transparência: recusado pelo conteúdo
  const opaque = await sharp({
    create: { width: 1600, height: 1600, channels: 3, background: "#FACC15" },
  })
    .png()
    .toBuffer();
  await page.getByLabel("Arquivo da arte").setInputFiles({
    name: "sol.png",
    mimeType: "image/png",
    buffer: opaque,
  });
  await page.getByLabel(/Li e aceito a licença/).check();
  await page.getByLabel(/Declaro que criei esta arte/).check();
  await page.getByRole("button", { name: "Enviar arte" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "precisa de fundo transparente",
  );

  // Círculo sobre fundo transparente: o editor traça o corte
  const sun = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1800"><circle cx="900" cy="900" r="600" fill="#FACC15"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  await page.getByLabel("Arquivo da arte").setInputFiles({
    name: "sol.png",
    mimeType: "image/png",
    buffer: sun,
  });
  const editor = page.getByRole("group", {
    name: "Enquadramento",
    exact: true,
  });
  await expect(editor.getByText(/A linha branca é o corte/)).toBeVisible();
  await expect(editor.getByLabel(/Borda branca: 2,5 mm/)).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await editor.getByLabel(/Borda branca/).fill("3");
  await expect(editor.getByText("Borda branca: 3 mm")).toBeVisible();
  await page.getByRole("button", { name: "Enviar arte" }).click();
  await expect(page).toHaveURL(/\?enviada=1$/);
  await expect(page.locator(".page-head .status")).toHaveText("Enviada");
});
