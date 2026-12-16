import { expect, test } from "./support/test";

for (const path of ["/", "/adesivos", "/entrar", "/carrinho"]) {
  test(`"Pular para o conteúdo" é o primeiro foco e leva ao conteúdo em ${path}`, async ({
    page,
  }) => {
    await page.goto(path);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Pular para o conteúdo" });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#conteudo")).toBeFocused();
  });
}
