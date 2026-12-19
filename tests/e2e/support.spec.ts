import { expect, test } from "./support/test";
import { signUp, signUpStaff, uniqueEmail } from "./support/accounts";
import { expectNoSeriousA11yViolations } from "./support/shop";

test("visitante abre chamado pelo rodapé e recebe o protocolo", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .getByRole("contentinfo")
    .getByRole("link", { name: "Fale com a gente" })
    .click();
  await expect(page).toHaveURL("/ajuda/contato");
  await expect(
    page.getByRole("heading", { name: "Fale com a gente" }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(page);

  const email = uniqueEmail("visita");
  await page.getByLabel("Nome").fill("Rui Visitante");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Assunto").selectOption({ label: "Dúvida" });
  await page.getByLabel("Mensagem").fill("Vocês fazem adesivo de 15 cm?");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();

  const done = page.getByRole("status");
  await expect(done).toContainText(/Chamado #A\d+ aberto/);
  await expect(done).toContainText(email);
  await expectNoSeriousA11yViolations(page);
});

test("o campo-armadilha descarta o envio de robô sem avisar", async ({
  page,
}) => {
  await page.goto("/ajuda/contato");
  await page.getByLabel("Nome").fill("Robô");
  await page.getByLabel("E-mail").fill(uniqueEmail("robo"));
  await page.getByLabel("Assunto").selectOption({ label: "Outro assunto" });
  await page.getByLabel("Mensagem").fill("Compre seguidores baratos agora!");
  await page.locator("#contact-site").fill("https://spam.example");
  await page.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Recebemos a sua mensagem.",
  );
  await expect(page.getByText(/#A\d+/)).toHaveCount(0);
});

test("cliente abre chamado, a equipe responde e a conversa continua na conta", async ({
  page,
  browser,
}) => {
  const customer = page;
  await signUp(customer, "Lia Chamado", uniqueEmail("chamado"));
  await customer.goto("/conta");
  await customer.getByRole("link", { name: "Ver meus chamados" }).click();
  await expect(customer).toHaveURL("/conta/atendimento");
  await customer.getByRole("link", { name: "Abrir um chamado" }).click();
  // Logado, valem o nome e o e-mail da conta
  await expect(customer.getByText("Você está escrevendo como")).toBeVisible();
  await expect(customer.getByLabel("Nome")).toHaveCount(0);
  await customer
    .getByLabel("Assunto")
    .selectOption({ label: "Troca ou defeito" });
  await customer
    .getByLabel("Mensagem")
    .fill("Um adesivo veio com o corte torto.");
  await customer.getByRole("button", { name: "Enviar mensagem" }).click();
  const heading = customer.getByRole("heading", {
    name: /Chamado #A\d+ aberto/,
  });
  await expect(heading).toBeVisible();
  const protocol = (await heading.textContent())!.match(/#A\d+/)![0];

  await customer.getByRole("link", { name: "Ver meus chamados" }).click();
  await customer.getByRole("link", { name: protocol }).click();
  await expect(
    customer.getByRole("heading", { name: `Chamado ${protocol}` }),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(customer);

  // A equipe vê na fila, anota e responde
  const staff = await (await browser.newContext()).newPage();
  await signUpStaff(staff, "Ola Operadora", ["OPERADOR_PRODUCAO"]);
  await staff.getByRole("link", { name: "Atendimento" }).click();
  await expect(staff).toHaveURL("/adm/atendimento");
  await expectNoSeriousA11yViolations(staff);
  await staff.getByRole("link", { name: protocol }).click();
  await staff.getByRole("button", { name: "Assumir o chamado" }).click();
  // O botão sai junto com o status ABERTO
  await expect(
    staff.getByRole("button", { name: "Assumir o chamado" }),
  ).toHaveCount(0);
  await expect(
    staff.getByText("Em atendimento", { exact: true }),
  ).toBeVisible();
  await staff
    .getByLabel("Nota", { exact: true })
    .fill("Conferir o lote da semana passada.");
  await staff.getByRole("button", { name: "Salvar nota" }).click();
  await expect(staff.getByText("Nota interna salva.")).toBeVisible();
  await staff
    .getByLabel("Resposta", { exact: true })
    .fill("Sentimos muito! Vamos reimprimir e reenviar sem custo.");
  await staff.getByRole("button", { name: "Enviar resposta" }).click();
  await expect(
    staff.getByText("Resposta enviada ao cliente por e-mail."),
  ).toBeVisible();
  await expectNoSeriousA11yViolations(staff);

  // O cliente vê a resposta, não a nota interna, e responde
  await customer.reload();
  await expect(
    customer.getByText("Vamos reimprimir e reenviar sem custo."),
  ).toBeVisible();
  await expect(customer.getByText("Conferir o lote")).toHaveCount(0);
  await customer.getByLabel("Nova mensagem").fill("Obrigada! Fico no aguardo.");
  await customer.getByRole("button", { name: "Enviar mensagem" }).click();
  await expect(
    customer.getByText("Mensagem enviada. A equipe responde em até 5 dias."),
  ).toBeVisible();

  // Chamado de outra pessoa é tratado como inexistente
  const other = await (await browser.newContext()).newPage();
  await signUp(other, "Ivo Curioso", uniqueEmail("curioso"));
  const path = `/conta/atendimento/${protocol.slice(1)}`;
  expect((await other.goto(path))?.status()).toBe(404);
  // E o cliente não entra na fila da equipe
  expect((await customer.goto("/adm/atendimento"))?.status()).toBe(403);
});
