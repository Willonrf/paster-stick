import { expect, test } from "@playwright/test";
import { signUpStaff } from "./support/accounts";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("produção imprime a folha de calibração em uma página A4", async ({
  page,
}) => {
  // ativar o 2FA pode esperar a próxima janela do TOTP
  test.slow();
  await signUpStaff(page, "Téo Calibra", ["OPERADOR_PRODUCAO"]);
  await page.goto("/adm/producao");
  await page.getByRole("link", { name: "Folha de calibração" }).click();
  await expect(
    page.getByRole("heading", { name: "Folha de calibração" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Baixar arquivo de corte (SVG)" }),
  ).toHaveAttribute("download", "paster-stick-calibracao-corte.svg");
  await expectNoSeriousA11yViolations(page);

  // A impressão leva só a folha, em uma página A4
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page[^s]/g)).toHaveLength(1);
  // A4 = 595 × 842 pt (o Chromium arredonda para 594,96 × 841,92)
  const [, w, h] =
    pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/) ?? [];
  expect(Number(w)).toBeCloseTo(595, 0);
  expect(Number(h)).toBeCloseTo(842, 0);
});
