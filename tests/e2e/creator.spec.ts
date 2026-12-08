import { expect, test } from "@playwright/test";
import { setRoles, signUp, uniqueEmail } from "./support/accounts";
import { withDb } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("artista faz o cadastro, edita o perfil e troca a chave Pix", async ({
  page,
}) => {
  const email = uniqueEmail("artista");
  await signUp(page, "Bia Nanquim", email);
  await setRoles(email, ["CLIENTE", "ARTISTA"]);

  await page.goto("/creatorzone");
  await expect(
    page.getByRole("heading", { name: "Boas-vindas à Creatorzone" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  await page.getByRole("link", { name: "Fazer meu cadastro" }).click();
  await expect(
    page.getByRole("heading", { name: "Cadastro de artista" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Termo de parceria/ }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  // CPF com dígito errado: a regra explica e nada é gravado
  await expect(page.getByLabel("Nome artístico")).toHaveValue("Bia Nanquim");
  await page.getByLabel("CPF ou CNPJ").fill("529.982.247-24");
  await page.getByLabel("Tipo da chave Pix").selectOption({ label: "E-mail" });
  await page.getByLabel("Chave Pix", { exact: true }).fill("bia@exemplo.com");
  await page.getByLabel(/Li e aceito o termo/).check();
  await page.getByRole("button", { name: "Concluir cadastro" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "CPF inválido.",
  );

  await page.getByLabel("CPF ou CNPJ").fill("529.982.247-25");
  await page.getByLabel("Tipo da chave Pix").selectOption({ label: "E-mail" });
  await page.getByLabel("Chave Pix", { exact: true }).fill("bia@exemplo.com");
  await page.getByLabel(/Li e aceito o termo/).check();
  await page.getByRole("button", { name: "Concluir cadastro" }).click();
  await expect(page).toHaveURL("/creatorzone");
  await expect(
    page.getByRole("heading", { name: "Olá, Bia Nanquim" }),
  ).toBeVisible();
  await expect(page.getByText("•••.•••.247-25")).toBeVisible();
  await expect(page.getByText("b•••@exemplo.com")).toBeVisible();
  await expect(page.getByText("20%")).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  // No banco, só cifrado
  const stored = await withDb(async (db) => {
    const { rows } = await db.query(
      `SELECT a.slug, a.document_enc, a.pix_key_enc FROM artist_profiles a JOIN users u ON u.id = a.user_id WHERE u.email = $1`,
      [email],
    );
    return rows[0];
  });
  expect(stored.slug).toMatch(/^bia-nanquim/);
  expect(JSON.stringify(stored)).not.toMatch(/52998224725|bia@exemplo/);

  // Perfil público
  await page.getByRole("link", { name: "Perfil", exact: true }).click();
  await expectNoSeriousA11yViolations(page);
  await page.getByLabel("Instagram").fill("https://instagram.com/bia");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "só o nome de usuário",
  );
  await page.getByLabel("Bio").fill("Nanquim, gatos e plantas de apartamento.");
  await page.getByLabel("Instagram").fill("@bia.nanquim");
  await page.getByLabel("Site ou portfólio").fill("https://bia.art");
  await page.getByRole("button", { name: "Salvar perfil" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Perfil salvo.",
  );
  await page.getByRole("link", { name: "Início" }).click();
  await expect(
    page.getByText("Nanquim, gatos e plantas de apartamento."),
  ).toBeVisible();

  // Troca da chave Pix: pede os dois dados e o aceite de novo
  await page.getByRole("link", { name: "Trocar dados de repasse" }).click();
  await expect(
    page.getByRole("heading", { name: "Repasse e termo" }),
  ).toBeVisible();
  await expect(page.getByText("Atual: b•••@exemplo.com.")).toBeVisible();
  await page.getByLabel("CPF ou CNPJ").fill("529.982.247-25");
  await page.getByLabel("Tipo da chave Pix").selectOption({ label: "Celular" });
  await page.getByLabel("Chave Pix", { exact: true }).fill("(11) 91234-5678");
  await page.getByLabel(/Li e aceito o termo/).check();
  await page.getByRole("button", { name: "Salvar dados de repasse" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText(
    "Dados de repasse atualizados.",
  );
  await page.getByRole("link", { name: "Início" }).click();
  await expect(page.getByText("(11) •••••-5678")).toBeVisible();
});

test("cliente não acessa o cadastro nem o perfil de artista", async ({
  page,
}) => {
  await signUp(page, "Leo Cliente", uniqueEmail("cliente-creator"));
  for (const path of ["/creatorzone/cadastro", "/creatorzone/perfil"]) {
    expect((await page.goto(path))?.status()).toBe(403);
  }
});

test("artista sem cadastro vai do perfil para o cadastro", async ({ page }) => {
  const email = uniqueEmail("artista-sem-cadastro");
  await signUp(page, "Rui Sem Cadastro", email);
  await setRoles(email, ["CLIENTE", "ARTISTA"]);
  await page.goto("/creatorzone/perfil");
  await expect(page).toHaveURL("/creatorzone/cadastro");
});
