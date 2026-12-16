import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import {
  PASSWORD,
  ageSessions,
  readyArtist,
  signUpStaff,
  signUpStaffWithAuthenticator,
} from "./support/accounts";
import { withDb } from "./support/db";
import { expectNoSeriousA11yViolations } from "./support/shop";

/**
 * Vendas já liberadas no extrato, direto no banco (o caminho faturado →
 * entregue → prazo é coberto na integração do payout): R$ 80,00 disponíveis
 * e R$ 10,00 ainda pendentes.
 */
async function seedSales(email: string) {
  return withDb(async (db) => {
    const {
      rows: [{ id }],
    } = await db.query(`SELECT id FROM users WHERE email = $1`, [email]);
    await db.query(
      `INSERT INTO ledger_entries (artist_id, type, pending_cents, available_cents, order_id, order_number, item_position, product_id, product_name, quantity, description)
       VALUES ($1, 'CREDITO_PENDENTE', 8000, 0, $2, 9001, 0, $4, 'Lua', 4, 'Pedido #9001 · Lua × 4'),
              ($1, 'DISPONIVEL', -8000, 8000, $2, 9001, 0, NULL, NULL, NULL, 'Pedido #9001: prazo de arrependimento encerrado'),
              ($1, 'CREDITO_PENDENTE', 1000, 0, $3, 9002, 0, $4, 'Lua', 1, 'Pedido #9002 · Lua × 1')`,
      [id, crypto.randomUUID(), crypto.randomUUID(), crypto.randomUUID()],
    );
    return id as string;
  });
}

async function confirm(page: Page, button: string) {
  await page.getByRole("button", { name: button }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Confirmar" })
    .click();
}

const metric = (page: Page, label: string) =>
  page.locator(".metrics > div").filter({ hasText: label }).locator("dd");

test("repasse ao artista: saldo, chave Pix, comissão e registro do Pix", async ({
  page,
  browser,
}) => {
  test.slow();
  const name = `Lia Nanquim ${Date.now()}`;
  const email = await readyArtist(page, name);
  const artistId = await seedSales(email);

  const admin = await (await browser.newContext()).newPage();
  const staff = await signUpStaffWithAuthenticator(admin, "Ada Financeiro", [
    "ADMIN",
  ]);
  await admin.getByRole("link", { name: "Artistas", exact: true }).click();
  await expect(admin).toHaveURL("/adm/artistas");
  const row = admin.getByRole("row").filter({ hasText: name });
  await expect(row).toContainText("R$ 80,00");
  await expect(row).toContainText("R$ 10,00");
  await expectNoSeriousA11yViolations(admin);
  await admin.getByRole("link", { name: /A repassar/ }).click();
  await row.getByRole("link", { name }).click();
  await expect(admin).toHaveURL(`/adm/artistas/${artistId}`);
  await expect(metric(admin, "Disponível")).toHaveText("R$ 80,00");
  await expect(metric(admin, "Pendente")).toHaveText("R$ 10,00");
  await expectNoSeriousA11yViolations(admin);

  // A chave completa só aparece quando pedida, e com login recente: com o
  // login de 20 min atrás, confirma senha e código e volta para a chave
  await expect(admin.getByText(email)).toHaveCount(0);
  await ageSessions(staff.email, 20);
  await admin.getByRole("button", { name: "Mostrar chave Pix" }).click();
  await expect(admin).toHaveURL(/\/entrar\?reautenticar=1/);
  await expect(
    admin.getByRole("heading", { name: "Confirme seu acesso" }),
  ).toBeVisible();
  await expect(admin.getByLabel("E-mail", { exact: true })).toHaveValue(
    staff.email,
  );
  await expectNoSeriousA11yViolations(admin);
  await admin.getByLabel("Senha").fill(PASSWORD);
  await admin.getByRole("button", { name: "Entrar", exact: true }).click();
  await admin.getByLabel("Código").fill(await staff.nextCode());
  await admin.getByRole("button", { name: "Verificar" }).click();
  await expect(admin).toHaveURL(/\/adm\/artistas\/[0-9a-f-]+\?mostrar=pix/);
  await expect(admin.locator("strong.pix-key")).toHaveText(email);

  await admin.getByLabel("Percentual (%)").fill("17,5");
  await admin.getByRole("button", { name: "Salvar comissão" }).click();
  await expect(admin.getByText("Comissão atualizada.")).toBeVisible();
  await expect(admin.getByText("Comissão de 17,5%")).toBeVisible();

  // Mais que o saldo: recusa e mantém o que foi digitado
  await admin.getByLabel("Valor do Pix (R$)").fill("100,00");
  await admin.getByLabel("Identificador do Pix").fill("E1234567820261209");
  await confirm(admin, "Registrar repasse");
  await expect(admin.getByRole("main").getByRole("alert")).toContainText(
    "maior que o saldo",
  );
  await admin.getByLabel("Valor do Pix (R$)").fill("80,00");
  await confirm(admin, "Registrar repasse");
  await expect(admin.getByText("Repasse registrado.")).toBeVisible();
  await expect(metric(admin, "Disponível")).toHaveText("R$ 0,00");
  await expect(metric(admin, "Repassado")).toHaveText("R$ 80,00");
  await expect(
    admin.getByRole("button", { name: "Registrar repasse" }),
  ).toHaveCount(0);
  await expect(
    admin.getByRole("table").last().getByText("E1234567820261209"),
  ).toBeVisible();
  await admin.close();

  // Equipe de produção e o artista não veem comissões nem repasses
  const operator = await (await browser.newContext()).newPage();
  await signUpStaff(operator, "Rui Operador", ["OPERADOR_PRODUCAO"]);
  for (const path of ["/adm/artistas", `/adm/artistas/${artistId}`]) {
    await operator.goto(path);
    await expect(
      operator.getByRole("heading", {
        name: "Esta área não está disponível para a sua conta.",
      }),
    ).toBeVisible();
  }
  await operator.close();
  expect((await page.goto(`/adm/artistas/${artistId}`))?.status()).toBe(403);

  // O artista vê as vendas por adesivo, o extrato e o repasse recebido
  await page.goto("/creatorzone");
  await page.getByRole("link", { name: "Vendas", exact: true }).click();
  await expect(page).toHaveURL("/creatorzone/vendas");
  await expect(metric(page, "Pendente")).toHaveText("R$ 10,00");
  await expect(metric(page, "Já recebido")).toHaveText("R$ 80,00");
  await expect(
    page.getByRole("row").filter({ hasText: "Lua" }).first(),
  ).toContainText("5");
  await expect(
    page
      .getByRole("region", { name: "Repasses recebidos" })
      .getByText("E1234567820261209"),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
});
