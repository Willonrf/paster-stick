import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { signUpStaff } from "./support/accounts";
import { seedProduct, uniqueSuffix, withDb } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("arte da casa: o admin enquadra com a prévia do contorno e o produto ganha impressão e vitrine", async ({
  page,
}) => {
  test.slow();
  const product = await seedProduct(`Estrela da Casa ${uniqueSuffix()}`);
  const id = await withDb(async (db) => {
    const {
      rows: [row],
    } = await db.query(
      `UPDATE products SET format = 'CONTORNO' WHERE slug = $1 RETURNING id`,
      [product.slug],
    );
    return row.id as string;
  });

  await signUpStaff(page, "Ana Catálogo", ["ADMIN"]);
  await page.goto(`/adm/catalogo/${id}`);
  const section = page.getByRole("region", {
    name: "Arte e arquivo de impressão",
  });
  await expect(section).toContainText("Produto da casa ainda sem arte");
  await expect(section).toContainText("PNG com fundo transparente ou SVG");

  // PNG opaco: recusado pelo conteúdo, como no envio do artista
  const opaque = await sharp({
    create: { width: 1600, height: 1600, channels: 3, background: "#FACC15" },
  })
    .png()
    .toBuffer();
  await section.getByLabel("Arquivo da arte").setInputFiles({
    name: "estrela.png",
    mimeType: "image/png",
    buffer: opaque,
  });
  await section.getByRole("button", { name: "Enviar a arte" }).click();
  await expect(section.getByRole("alert")).toContainText(
    "precisa de fundo transparente",
  );

  // Arte com fundo transparente: o editor mostra a linha de corte
  const star = await sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="1800" height="1800"><polygon points="900,150 1100,700 1650,700 1200,1050 1380,1600 900,1270 420,1600 600,1050 150,700 700,700" fill="#EC4899"/></svg>',
    ),
  )
    .png()
    .toBuffer();
  await section.getByLabel("Arquivo da arte").setInputFiles({
    name: "estrela.png",
    mimeType: "image/png",
    buffer: star,
  });
  const editor = section.getByRole("group", {
    name: "Enquadramento",
    exact: true,
  });
  await expect(editor.getByText(/A linha branca é o corte/)).toBeVisible();
  await editor.getByLabel(/Borda branca/).fill("3");
  await expect(editor.getByText("Borda branca: 3 mm")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await expect(section.getByLabel(/Usar a imagem gerada/)).toBeChecked();
  await section.getByRole("button", { name: "Enviar a arte" }).click();
  await expect(section.getByRole("status").last()).toContainText(
    "Arte enviada",
  );

  // O worker gera impressão, corte e vitrine
  await expect(async () => {
    await page.reload();
    await expect(
      section.getByRole("link", { name: "Baixar o arquivo de corte" }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await expect(
    section.getByRole("link", { name: "Baixar o arquivo de impressão" }),
  ).toBeVisible();
  await expect(
    section.getByRole("img", { name: /Vitrine gerada da arte/ }),
  ).toBeVisible();
  await expect(section.getByLabel("Trocar o arquivo da arte")).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // A loja mostra a vitrine gerada (com a marca d'água)
  await page.goto(`/adesivos/${product.slug}`);
  const image = page
    .locator('img[src^="/_next/image?url=%2Fimagens%2Fartes%2F"]')
    .first();
  await expect(image).toBeVisible();
  await expect
    .poll(() => image.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);

  // A arte da casa não entra na fila da curadoria
  await page.goto("/adm/curadoria");
  await expect(page.getByRole("main")).not.toContainText(product.name);
});
