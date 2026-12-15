import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import {
  authenticator,
  setRoles,
  signIn,
  signOut,
  signUp,
  uniqueEmail,
} from "./support/accounts";

test("área logada exige login e volta para onde o cliente queria ir", async ({
  page,
}) => {
  await page.goto("/conta/seguranca");
  await expect(page).toHaveURL("/entrar?proximo=%2Fconta%2Fseguranca");
  await expect(page.getByRole("heading", { name: "Entrar" })).toBeVisible();
});

test("cliente cria conta e não acessa as áreas de artista e da equipe", async ({
  page,
}) => {
  await signUp(page, "Ana Clara", uniqueEmail("cliente"));
  await expect(page.getByRole("heading", { name: "Olá, Ana!" })).toBeVisible();

  for (const path of ["/adm", "/creatorzone"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(403);
    await expect(
      page.getByRole("heading", {
        name: "Esta área não está disponível para a sua conta.",
      }),
    ).toBeVisible();
  }

  await page.getByRole("link", { name: "Ir para minha conta" }).click();
  await signOut(page);
  await expect(page).toHaveURL("/entrar");
  await page.goto("/conta");
  await expect(page).toHaveURL(/\/entrar\?proximo=/);
});

test("senha errada mostra o erro e, repetida, bloqueia a conta", async ({
  page,
}) => {
  const email = uniqueEmail("senha-errada");
  await page.goto("/entrar");
  const alert = page.getByRole("main").getByRole("alert");
  const password = page.getByLabel("Senha");
  const submit = page.getByRole("button", { name: "Entrar", exact: true });
  for (let attempt = 1; attempt <= 5; attempt++) {
    await page.getByLabel("E-mail", { exact: true }).fill(email);
    await password.fill(`senha-errada-${attempt}00`);
    // Espera a resposta da Server Action: o alerta repete o mesmo texto
    await Promise.all([
      page.waitForResponse((r) => r.request().method() === "POST"),
      submit.click(),
    ]);
    await expect(alert).toHaveText("E-mail ou senha incorretos.");
    // O React limpa o formulário ao fim da action: preencher antes disso
    // perde o que foi digitado e o próximo clique não envia nada
    await expect(password).toHaveValue("");
    await expect(submit).toBeEnabled();
  }
  await page.getByLabel("E-mail", { exact: true }).fill(email);
  await page.getByLabel("Senha").fill("senha-errada-600");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(alert).toContainText(
    "Muitas tentativas erradas nesta conta. Tente de novo em 1 min",
  );
});

test("artista aprovado acessa a creatorzone", async ({ page }) => {
  const email = uniqueEmail("artista");
  await signUp(page, "Caio Traço", email);
  await setRoles(email, ["CLIENTE", "ARTISTA"]);
  await page.goto("/creatorzone");
  await expect(
    page.getByRole("heading", { name: "Boas-vindas à Creatorzone" }),
  ).toBeVisible();
  await expect(page.getByText("Creator", { exact: true })).toBeVisible();
});

test("equipe precisa de 2FA para entrar no /adm", async ({ page }) => {
  // O segundo código pode esperar até 30 s pela próxima janela do TOTP
  test.slow();
  const email = uniqueEmail("admin");
  await signUp(page, "Dora Admin", email);
  await setRoles(email, ["ADMIN"]);

  // sem 2FA: vai para a ativação, com aviso
  await page.goto("/adm");
  await expect(page).toHaveURL("/conta/seguranca?proximo=%2Fadm");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "precisam ativar a verificação em duas etapas",
  );

  await page.getByLabel("Confirme sua senha").fill("adesivo-holografico-123");
  await page
    .getByRole("button", { name: "Ativar verificação em duas etapas" })
    .click();
  await expect(
    page.getByRole("img", { name: /QR code para adicionar a Paster Stick/ }),
  ).toBeVisible();
  const secret = (await page.getByTestId("totp-secret").textContent())!.replace(
    /\s/g,
    "",
  );
  const nextCode = authenticator(secret);
  await page.getByLabel("Código de 6 dígitos").fill(await nextCode());
  await page.getByRole("button", { name: "Confirmar e concluir" }).click();
  await expect(page).toHaveURL("/adm");
  await expect(
    page.getByRole("heading", { name: "Painel administrativo" }),
  ).toBeVisible();

  // próximo login pede o código
  await signOut(page);
  await signIn(page, email, "/adm");
  await expect(page).toHaveURL("/entrar/verificar?proximo=%2Fadm");
  await page.getByLabel("Código").fill("000000");
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "Código inválido ou expirado.",
  );
  await page.getByLabel("Código").fill(await nextCode());
  await page.getByRole("button", { name: "Verificar" }).click();
  await expect(page).toHaveURL("/adm");
});

for (const path of ["/entrar", "/cadastro", "/acesso-negado"]) {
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
