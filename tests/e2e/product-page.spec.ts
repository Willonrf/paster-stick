import { expect, test } from "@playwright/test";
import { seedProduct, uniqueSuffix } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";

// Quadrado roxo de 8 × 8 px (a imagem de vitrine do teste)
const IMAGE =
  "data:image/svg+xml," +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 8"><rect width="8" height="8" fill="#6D28D9"/></svg>',
  );

test("produto: amplia a imagem e compara os tamanhos com um cartão", async ({
  page,
}) => {
  const { slug, name } = await seedProduct(`Lupa ${uniqueSuffix()}`, {
    format: "REDONDO",
    imageUrl: IMAGE,
  });
  await page.goto(`/adesivos/${slug}`);

  const compare = page.getByRole("img", { name: /Comparação de tamanho/ });
  await expect(compare).toHaveAccessibleName(
    "Comparação de tamanho: 8 cm, 12 cm ao lado de um cartão de crédito de 8,6 × 5,4 cm.",
  );
  await expect(compare.locator("circle.size-edge")).toHaveCount(2);

  await page.getByRole("link", { name: /Ampliar a imagem/ }).click();
  const zoom = page.getByRole("dialog", { name: "Imagem ampliada" });
  await expect(zoom).toBeVisible();
  await expect(
    zoom.getByRole("img", { name: `Adesivo ${name}` }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  const stage = zoom.getByRole("button", { name: "Aproximar" });
  await stage.click();
  await expect(zoom.getByRole("button", { name: "Afastar" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.keyboard.press("Escape");
  await expect(zoom).toBeHidden();
  await expectNoSeriousA11yViolations(page);
});
