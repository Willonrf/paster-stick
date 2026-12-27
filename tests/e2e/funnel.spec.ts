import type { Page } from "@playwright/test";
import { expect, test } from "./support/test";
import { signUpStaff } from "./support/accounts";
import { buyWithPix, expectNoSeriousA11yViolations } from "./support/shop";

const STEPS = [
  "Produto visto",
  "Item adicionado ao carrinho",
  "Checkout aberto",
  "Pedido criado",
  "Pagamento gerado",
  "Pedido pago",
];

/** Totais do funil no painel, por etapa. */
async function funnelTotals(page: Page) {
  const table = page.getByRole("region", { name: /Funil de compra/ });
  const totals: Record<string, number> = {};
  for (const step of STEPS) {
    const row = table.getByRole("row", { name: new RegExp(`^${step}`) });
    totals[step] = Number(await row.getByRole("cell").first().textContent());
  }
  return totals;
}

test("funil de compra: cada etapa de uma compra aparece no painel do ADMIN", async ({
  page,
  browser,
}) => {
  await signUpStaff(page, "Ada Funil", ["ADMIN"]);
  await expect(
    page.getByRole("heading", { name: "Funil de compra nos últimos 30 dias" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);
  const before = await funnelTotals(page);

  // Outra pessoa compra do produto ao pagamento (Pix simulado)
  const customer = await (await browser.newContext()).newPage();
  await buyWithPix(customer, "Cliente Funil");
  await customer.close();

  // As etapas do site contam depois da resposta; as do pedido, pelo worker
  await expect(async () => {
    await page.reload();
    const after = await funnelTotals(page);
    for (const step of STEPS) expect(after[step]).toBeGreaterThan(before[step]);
  }).toPass({ timeout: 20_000 });
});
