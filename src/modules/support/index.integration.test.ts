import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { AccessDeniedError, type CurrentUser } from "@/modules/identity";
import { notificationHandlers } from "@/modules/notification";
import { dispatchBatch } from "@/shared/events";
import { createMemoryMailer } from "@/shared/mail";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import {
  addTicketNote,
  assumeTicket,
  closeTicket,
  countSupportQueue,
  getMyTicket,
  getTicketForStaff,
  listMyTickets,
  listSupportQueue,
  listTicketOrders,
  openTicket,
  purgeOldTickets,
  replyToMyTicket,
  replyToTicket,
  supportHandlers,
} from ".";

let db: DataSource;
const env = { ...process.env };
const mailer = createMemoryMailer();

const staff: CurrentUser = {
  id: "operador-1",
  email: "operador@exemplo.com",
  name: "Operador",
  roles: ["OPERADOR_PRODUCAO"],
  twoFactorEnabled: true,
};
const customer = (id: string): CurrentUser => ({
  id,
  email: `${id}@exemplo.com`,
  name: "Lia Adesivos",
  roles: ["CLIENTE"],
  twoFactorEnabled: false,
});

async function orderOf(
  customerId: string,
  status: string,
  deliveredDaysAgo?: number,
) {
  const id = crypto.randomUUID();
  const [{ number }] = await db.query(
    `INSERT INTO orders (id, customer_id, customer_email, customer_name, status, subtotal_cents, discount_cents, shipping_cents, total_cents, shipping_service, shipping_days, shipping_address, payment_method, expires_at)
     VALUES ($1, $2, 'x@exemplo.com', 'X', $3, 1000, 0, 0, 1000, 'PAC', 5, '{}'::jsonb, 'PIX', now())
     RETURNING number`,
    [id, customerId, status],
  );
  if (deliveredDaysAgo !== undefined) {
    await db.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, at)
       VALUES ($1, 'ENVIADO', 'ENTREGUE', now() - make_interval(days => $2))`,
      [id, deliveredDaysAgo],
    );
  }
  return { id, number: number as number };
}

const events = (type: string, ticketId: string) =>
  db.query(
    `SELECT version, payload FROM outbox_events WHERE type = $1 AND aggregate_id = $2`,
    [type, ticketId],
  );

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
});

afterAll(async () => {
  await db.destroy();
  process.env = env;
});

describe("central de atendimento (L1)", () => {
  it("visitante abre chamado, recebe o protocolo e a equipe responde por e-mail", async () => {
    const opened = await openTicket(null, {
      name: "  Visitante  ",
      email: " Visita@Exemplo.com ",
      subject: "DUVIDA",
      message: "Vocês fazem adesivo de 15 cm?",
    });
    expect(opened).toEqual({
      number: 1001,
      email: "visita@exemplo.com",
      withdrawal: null,
    });

    const ticket = (await getTicketForStaff(staff, 1001))!;
    expect(ticket).toMatchObject({
      customerId: null,
      name: "Visitante",
      status: "ABERTO",
      urgency: "no_prazo",
    });
    expect(await events("atendimento.aberto", ticket.id)).toEqual([
      {
        version: 1,
        payload: {
          ticketId: ticket.id,
          number: 1001,
          customerId: null,
          email: "visita@exemplo.com",
          subject: "DUVIDA",
          subjectLabel: "Dúvida",
        },
      },
    ]);

    await assumeTicket(staff, 1001);
    await addTicketNote(staff, 1001, "Ver com a produção se dá para 15 cm.");
    await replyToTicket(
      staff,
      1001,
      "Olá! Por enquanto os tamanhos são 5, 8 e 12 cm.\n\nObrigado pelo contato.",
    );
    const answered = (await getTicketForStaff(staff, 1001))!;
    expect(answered).toMatchObject({ status: "RESPONDIDO", urgency: null });
    expect(answered.messages.map((m) => [m.author, m.internal])).toEqual([
      ["CLIENTE", false],
      ["EQUIPE", true],
      ["EQUIPE", false],
    ]);

    // A auditoria registra as ações da equipe, sem o texto da conversa
    const audit = await db.query(
      `SELECT action, after FROM audit_logs WHERE entity_id = $1 ORDER BY at`,
      [ticket.id],
    );
    expect(audit.map((a: { action: string }) => a.action)).toEqual([
      "atendimento.assumido",
      "atendimento.respondido",
    ]);
    expect(JSON.stringify(audit)).not.toContain("12 cm");

    // E-mails: o protocolo (sem o texto digitado) e a resposta
    await dispatchBatch({
      dataSource: db,
      handlers: notificationHandlers({
        mailer,
        siteUrl: "https://loja.exemplo",
      }),
    });
    const sent = mailer.sent.filter((m) => m.to === "visita@exemplo.com");
    expect(sent.map((m) => m.subject)).toEqual([
      "Chamado #A1001 recebido | Paster Stick",
      "Resposta ao chamado #A1001 | Paster Stick",
    ]);
    expect(sent[0].text).not.toContain("15 cm");
    expect(sent[1].text).toContain(
      "Por enquanto os tamanhos são 5, 8 e 12 cm.",
    );
    expect(sent[1].text).toContain("abra um novo chamado");

    await closeTicket(staff, 1001);
    await expect(replyToTicket(staff, 1001, "Mais uma coisa.")).rejects.toThrow(
      "encerrado",
    );
  });

  it("valida o formulário de quem não tem conta", async () => {
    const base = { subject: "DUVIDA", message: "Mensagem com tamanho bom." };
    await expect(
      openTicket(null, { ...base, name: "A", email: "a@exemplo.com" }),
    ).rejects.toThrow("Informe o seu nome.");
    await expect(
      openTicket(null, { ...base, name: "Ana", email: "sem-arroba" }),
    ).rejects.toThrow("Informe um e-mail válido.");
    await expect(
      openTicket(null, {
        ...base,
        name: "Ana",
        email: "a@exemplo.com",
        message: "curta",
      }),
    ).rejects.toThrow("pelo menos 10");
    await expect(
      openTicket(null, {
        ...base,
        name: "Ana",
        email: "a@exemplo.com",
        subject: "OUTRA",
      }),
    ).rejects.toThrow("Escolha o assunto.");
    // Sem conta não há pedido para ligar
    await expect(
      openTicket(null, {
        ...base,
        name: "Ana",
        email: "a@exemplo.com",
        orderId: crypto.randomUUID(),
      }),
    ).rejects.toThrow("Pedido não encontrado.");
  });

  it("cliente liga o próprio pedido, vê só os próprios chamados e nunca as notas internas", async () => {
    const lia = customer("cliente-lia");
    const ivo = customer("cliente-ivo");
    const order = await orderOf(lia.id, "ENVIADO");
    const other = await orderOf(ivo.id, "ENVIADO");

    expect((await listTicketOrders(lia)).map((o) => o.id)).toEqual([order.id]);
    // Pedido de outra pessoa é tratado como inexistente
    await expect(
      openTicket(lia, {
        subject: "PEDIDO",
        orderId: other.id,
        message: "Onde está o meu pedido?",
      }),
    ).rejects.toThrow("Pedido não encontrado.");

    const { number } = await openTicket(lia, {
      // Logado, valem o nome e o e-mail da conta
      name: "Outro Nome",
      email: "outro@exemplo.com",
      subject: "PEDIDO",
      orderId: order.id,
      message: "Onde está o meu pedido?",
    });
    const staffView = (await getTicketForStaff(staff, number))!;
    expect(staffView).toMatchObject({
      customerId: lia.id,
      email: "cliente-lia@exemplo.com",
      orderId: order.id,
      orderNumber: order.number,
    });

    await addTicketNote(staff, number, "Cliente já ligou antes.");
    await replyToTicket(staff, number, "Seu pedido sai amanhã.");
    const mine = (await getMyTicket(lia, number))!;
    expect(mine.messages.map((m) => m.body)).toEqual([
      "Onde está o meu pedido?",
      "Seu pedido sai amanhã.",
    ]);
    expect(await getMyTicket(ivo, number)).toBeNull();
    expect((await listMyTickets(ivo)).length).toBe(0);
    expect((await listMyTickets(lia)).map((t) => t.number)).toEqual([number]);
    await expect(
      replyToMyTicket(ivo, number, "Tentando responder o de outra pessoa."),
    ).rejects.toThrow("Chamado não encontrado.");

    // A mensagem nova do cliente reabre a espera da equipe
    await replyToMyTicket(lia, number, "Obrigada! Chegou o rastreio.");
    expect(await getTicketForStaff(staff, number)).toMatchObject({
      status: "ABERTO",
      urgency: "no_prazo",
    });
  });

  it("arrependimento: orienta conforme a entrega e o prazo de 7 dias", async () => {
    const bia = customer("cliente-bia");
    const recent = await orderOf(bia.id, "ENTREGUE", 3);
    const old = await orderOf(bia.id, "ENTREGUE", 10);
    const shipping = await orderOf(bia.id, "ENVIADO");
    const open = (orderId: string) =>
      openTicket(bia, {
        subject: "ARREPENDIMENTO",
        orderId,
        message: "Quero desistir da compra, por favor.",
      });
    expect((await open(recent.id)).withdrawal).toBe("no_prazo");
    expect((await open(old.id)).withdrawal).toBe("fora_do_prazo");
    expect((await open(shipping.id)).withdrawal).toBe("nao_entregue");
  });

  it("fila da equipe: prazo, alerta no 4º dia e contagem do painel", async () => {
    const { number } = await openTicket(null, {
      name: "Atrasado",
      email: "atrasado@exemplo.com",
      subject: "OUTRO",
      message: "Chamado que ficou esquecido.",
    });
    await db.query(
      `UPDATE support_tickets SET awaiting_since = now() - interval '4 days 1 hour' WHERE number = $1`,
      [number],
    );
    const queue = await listSupportQueue(staff, "aguardando");
    // O mais antigo primeiro
    expect(queue[0]).toMatchObject({ number, urgency: "alerta" });
    const counts = await countSupportQueue(staff);
    expect(counts.alerta).toBe(1);
    expect(counts.aguardando).toBe(queue.length);
    expect(
      (await listSupportQueue(staff, "respondidos")).every(
        (t) => t.status === "RESPONDIDO",
      ),
    ).toBe(true);
    expect(
      (await listSupportQueue(staff, "encerrados")).map((t) => t.number),
    ).toContain(1001);
  });

  it("só a equipe com 2FA mexe na fila", async () => {
    const lia = customer("cliente-lia");
    await expect(listSupportQueue(lia, "aguardando")).rejects.toBeInstanceOf(
      AccessDeniedError,
    );
    await expect(
      getTicketForStaff({ ...staff, twoFactorEnabled: false }, 1001),
    ).rejects.toBeInstanceOf(AccessDeniedError);
    await expect(
      replyToTicket(lia, 1001, "Resposta indevida aqui."),
    ).rejects.toBeInstanceOf(AccessDeniedError);
  });

  it("LGPD: anonimiza os chamados da conta excluída; retenção apaga encerrados há 5 anos", async () => {
    const gil = customer("cliente-gil");
    const { number } = await openTicket(gil, {
      subject: "DUVIDA",
      message: "Uma dúvida antes de excluir a conta.",
    });
    const [handler] = supportHandlers();
    await db.transaction((manager) =>
      handler.handle(
        {
          id: crypto.randomUUID(),
          type: "usuario.anonimizado",
          version: 1,
          aggregateId: gil.id,
          occurredAt: new Date(),
          payload: {
            userId: gil.id,
            anonymizedEmail: "excluida-x@anonimo.invalid",
          },
        },
        manager,
      ),
    );
    expect(await getTicketForStaff(staff, number)).toMatchObject({
      name: "Conta excluída",
      email: "excluida-x@anonimo.invalid",
    });

    await closeTicket(staff, number);
    expect(await purgeOldTickets()).toBe(0);
    await db.query(
      `UPDATE support_tickets SET closed_at = now() - interval '5 years 1 day' WHERE number = $1`,
      [number],
    );
    expect(await purgeOldTickets()).toBe(1);
    expect(await getTicketForStaff(staff, number)).toBeNull();
  });
});
