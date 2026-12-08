import { randomUUID } from "node:crypto";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import { dispatchBatch, type EventHandler } from "@/shared/events";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import {
  discardDeadLetter,
  listAuditLogs,
  listDeadLetters,
  parseAuditFilters,
  recordAuditLog,
  retryDeadLetter,
} from ".";

let db: DataSource;
const env = { ...process.env };
let adminId: string;
let admin: CurrentUser;

const staff = (roles: CurrentUser["roles"]): CurrentUser => ({
  id: randomUUID(),
  email: "equipe@exemplo.com",
  name: "Equipe",
  roles,
  twoFactorEnabled: true,
});

async function deadLetter(type: string, payload: object) {
  const id = randomUUID();
  await db.query(
    `INSERT INTO outbox_events (id, type, version, aggregate_id, payload, occurred_at, available_at, attempts, last_error, dead_lettered_at)
     VALUES ($1, $2, 1, $3, $4, now(), now(), 10, 'Pagamento aprovado para o pedido #1001 em EXPIRADO: reembolse.', now())`,
    [id, type, randomUUID(), JSON.stringify(payload)],
  );
  return id;
}

const audit = (entry: Parameters<typeof recordAuditLog>[1]) =>
  db.transaction((manager) => recordAuditLog(manager, entry));

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
  [{ id: adminId }] = await db.query(
    `INSERT INTO users (name, email, email_verified, roles) VALUES ('Ari Admin', 'ari@exemplo.com', true, '["ADMIN"]') RETURNING id`,
  );
  admin = { ...staff(["ADMIN"]), id: adminId };
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

describe("auditoria", () => {
  it("lista as ações com autor, filtro por área e busca", async () => {
    const orderId = randomUUID();
    await audit({
      actorId: adminId,
      action: "ordering.pedido_cancelado",
      entityType: "order",
      entityId: orderId,
      before: { status: "PAGO" },
      after: { status: "CANCELADO" },
    });
    await audit({
      actorId: null,
      action: "identity.papeis_alterados",
      entityType: "user",
      entityId: adminId,
    });
    await audit({
      actorId: randomUUID(), // conta que não existe mais
      action: "pricing.cupom_criado",
      entityType: "coupon",
      entityId: randomUUID(),
    });

    const all = await listAuditLogs(admin, parseAuditFilters({}));
    expect(all.hasNext).toBe(false);
    expect(all.logs.map((l) => l.action)).toEqual([
      "pricing.cupom_criado",
      "identity.papeis_alterados",
      "ordering.pedido_cancelado",
    ]);
    expect(all.logs[0].actor).toBeNull();
    expect(all.logs[2]).toMatchObject({
      actor: { name: "Ari Admin", email: "ari@exemplo.com" },
      before: { status: "PAGO" },
      after: { status: "CANCELADO" },
      at: expect.any(Date),
    });

    const ordering = await listAuditLogs(
      admin,
      parseAuditFilters({ contexto: "ordering" }),
    );
    expect(ordering.logs.map((l) => l.entityId)).toEqual([orderId]);
    const byId = await listAuditLogs(
      admin,
      parseAuditFilters({ busca: orderId }),
    );
    expect(byId.logs).toHaveLength(1);
    // Espaço vale como "_" e % digitado não vira curinga
    expect(
      (await listAuditLogs(admin, parseAuditFilters({ busca: "cupom criado" })))
        .logs,
    ).toHaveLength(1);
    expect(
      (await listAuditLogs(admin, parseAuditFilters({ busca: "%" }))).logs,
    ).toHaveLength(0);
  });

  it("pagina de 50 em 50", async () => {
    for (let i = 0; i < 52; i++) {
      await audit({
        actorId: adminId,
        action: "catalog.produto_alterado",
        entityType: "product",
        entityId: `p-${i}`,
      });
    }
    const filters = parseAuditFilters({ contexto: "catalog" });
    const first = await listAuditLogs(admin, filters);
    expect(first.logs).toHaveLength(50);
    expect(first.hasNext).toBe(true);
    const second = await listAuditLogs(admin, { ...filters, page: 2 });
    expect(second.logs.map((l) => l.entityId)).toEqual(["p-1", "p-0"]);
    expect(second.hasNext).toBe(false);
  });

  it("só o ADMIN vê", async () => {
    await expect(
      listAuditLogs(staff(["OPERADOR_PRODUCAO"]), parseAuditFilters({})),
    ).rejects.toThrow();
    await expect(
      listAuditLogs(staff(["CLIENTE"]), parseAuditFilters({})),
    ).rejects.toThrow();
    await expect(
      listAuditLogs(
        { ...admin, twoFactorEnabled: false },
        parseAuditFilters({}),
      ),
    ).rejects.toThrow();
  });
});

describe("dead letter", () => {
  it("reprocessa: o evento volta para a fila e o worker entrega de novo", async () => {
    const id = await deadLetter("teste.reprocessar", { orderId: randomUUID() });
    const { events, pending } = await listDeadLetters(admin, "pendentes");
    expect(pending).toBeGreaterThanOrEqual(1);
    expect(events.find((e) => e.id === id)).toMatchObject({
      type: "teste.reprocessar",
      attempts: 10,
      lastError: expect.stringContaining("reembolse"),
    });

    await retryDeadLetter(admin, id);
    // Repetir (dois cliques) não volta de novo
    await expect(retryDeadLetter(admin, id)).rejects.toThrow(
      "não está mais na dead letter",
    );
    const delivered: string[] = [];
    const handler: EventHandler = {
      name: "teste.reprocessar_handler",
      eventType: "teste.reprocessar",
      handle: async (event) => {
        delivered.push(event.id);
      },
    };
    await dispatchBatch({ dataSource: db, handlers: [handler] });
    expect(delivered).toEqual([id]);
    const [audited] = await db.query(
      `SELECT actor_id, before FROM audit_logs WHERE action = 'fila.evento_reprocessado' AND entity_id = $1`,
      [id],
    );
    expect(audited).toMatchObject({
      actor_id: adminId,
      before: { attempts: 10 },
    });
  });

  it("encerra sem reprocessar, com o que foi feito", async () => {
    const id = await deadLetter("teste.encerrar", {});
    await expect(discardDeadLetter(admin, id, "ok")).rejects.toThrow("3 a 300");
    await discardDeadLetter(admin, id, "Reembolsado no painel do Mercado Pago");
    await expect(retryDeadLetter(admin, id)).rejects.toThrow(
      "não está mais na dead letter",
    );
    const pending = await listDeadLetters(admin, "pendentes");
    expect(pending.events.some((e) => e.id === id)).toBe(false);
    const resolved = await listDeadLetters(admin, "resolvidos");
    expect(resolved.events.find((e) => e.id === id)?.processedAt).toEqual(
      expect.any(Date),
    );
    const [audited] = await db.query(
      `SELECT after FROM audit_logs WHERE action = 'fila.evento_descartado' AND entity_id = $1`,
      [id],
    );
    expect(audited.after).toMatchObject({
      type: "teste.encerrar",
      reason: "Reembolsado no painel do Mercado Pago",
    });
  });

  it("só o ADMIN vê e age; id inválido é recusado", async () => {
    const operador = staff(["OPERADOR_PRODUCAO"]);
    const id = await deadLetter("teste.permissao", {});
    await expect(listDeadLetters(operador, "pendentes")).rejects.toThrow();
    await expect(retryDeadLetter(operador, id)).rejects.toThrow();
    await expect(
      discardDeadLetter(operador, id, "tentativa"),
    ).rejects.toThrow();
    await expect(retryDeadLetter(admin, "x")).rejects.toThrow(
      "Evento não encontrado",
    );
    await expect(discardDeadLetter(admin, "x", "motivo")).rejects.toThrow(
      "Evento não encontrado",
    );
  });
});
