import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

test("landing apresenta o manifesto e leva ao próximo passo", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "o que é humano vale ainda mais",
  );

  await page.getByRole("link", { name: "Criar meus adesivos" }).click();
  await expect(page).toHaveURL("/em-construcao");
});

for (const path of ["/", "/em-construcao"]) {
  test(`${path} não tem violações sérias de acessibilidade`, async ({
    page,
  }) => {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const serious = violations.filter((v) =>
      ["serious", "critical"].includes(v.impact ?? ""),
    );
    expect(serious, JSON.stringify(serious, null, 2)).toEqual([]);
  });
}
