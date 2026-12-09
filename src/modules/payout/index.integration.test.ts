import { randomUUID } from "node:crypto";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import type {
  PedidoCanceladoV1,
  PedidoFaturadoV2,
  PedidoStatusAlteradoV1,
} from "@/modules/ordering";
import { dispatchBatch, outboxEventBus } from "@/shared/events";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import {
  getArtistBalances,
  getArtistStatement,
  getMyArtistStatement,
  payoutHandlers,
  registerArtistPayout,
  releaseDueCommissions,
} from ".";

// Contratos reais do ordering publicados no outbox e processados pelo
// worker (dispatchBatch) com os handlers do payout.
let db: DataSource;
const env = { ...process.env };

const admin: CurrentUser = {
  id: randomUUID(),
  email: "admin@exemplo.com",
  name: "Admin",
  roles: ["ADMIN"],
  twoFactorEnabled: true,
  authenticatedAt: new Date(),
};

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
});

async function publish(type: string, version: number, payload: object) {
  await db.transaction((manager) =>
    outboxEventBus.publish(manager, [
      {
        type,
        version,
        aggregateId: (payload as { orderId: string }).orderId,
        payload,
      },
    ]),
  );
  for (;;) {
    const result = await dispatchBatch({
      dataSource: db,
      handlers: payoutHandlers(),
    });
    expect(result.failed + result.deadLettered).toBe(0);
    if (result.claimed === 0) return;
  }
}

let number = 2000;
async function invoice(
  artistId: string,
  totals: number[],
  productId: string = randomUUID(),
) {
  const orderId = randomUUID();
  const payload: PedidoFaturadoV2 = {
    orderId,
    number: ++number,
    customerId: randomUUID(),
    invoiceNumber: "123",
    items: [
      ...totals.map((totalCents) => ({
        sku: "PS-LUA-8x8-VB",
        productId,
        productName: "Lua",
        size: "8x8",
        material: "VINIL_BRILHO",
        quantity: 1,
        totalCents,
        artistId,
        commissionBps: 2000,
        format: "QUADRADO",
      })),
      {
        sku: "PS-CASA-8x8-VB",
        productId: randomUUID(),
        productName: "Da casa",
        size: "8x8",
        material: "VINIL_BRILHO",
        quantity: 1,
        totalCents: 5_000,
        artistId: null,
        commissionBps: null,
        format: "QUADRADO",
      },
    ],
  };
  await publish("pedido.faturado", 2, payload);
  return orderId;
}

async function setStatus(orderId: string, to: string) {
  const payload: PedidoStatusAlteradoV1 = {
    orderId,
    number: 1,
    customerId: randomUUID(),
    email: "cliente@exemplo.com",
    name: "Cliente",
    from: null,
    to: to as PedidoStatusAlteradoV1["to"],
    reason: null,
  };
  await publish("pedido.status_alterado", 1, payload);
}

const balanceOf = async (artistId: string) =>
  (await getArtistStatement(admin, artistId)).balance;

describe("extrato do artista", () => {
  it("faturado → pendente; entregue + 7 dias → disponível; repasse", async () => {
    const artistId = randomUUID();
    const orderId = await invoice(artistId, [10_000, 20_000, 3_000]);
    // Reentrega do evento não duplica o crédito
    await db.query(
      `UPDATE outbox_events SET processed_at = NULL, available_at = now() - interval '1 minute' WHERE aggregate_id = $1`,
      [orderId],
    );
    await db.query(`DELETE FROM processed_events`);
    await publish("pedido.status_alterado", 1, {
      orderId,
      to: "ENVIADO",
    });
    expect(await balanceOf(artistId)).toEqual({
      pendingCents: 6_600,
      availableCents: 0,
      paidCents: 0,
    });

    // Entregue agora: libera só depois do prazo
    await setStatus(orderId, "ENTREGUE");
    await releaseDueCommissions();
    expect((await balanceOf(artistId)).availableCents).toBe(0);
    const [hold] = await db.query(
      `SELECT release_at - now() > interval '6 days 23 hours' AS later FROM commission_holds WHERE order_id = $1`,
      [orderId],
    );
    expect(hold.later).toBe(true);

    // Prazo vencido (simulado no banco): o job libera uma vez só
    await db.query(
      `UPDATE commission_holds SET release_at = now() - interval '1 minute' WHERE order_id = $1`,
      [orderId],
    );
    expect(await releaseDueCommissions()).toBeGreaterThanOrEqual(1);
    expect(await releaseDueCommissions()).toBe(0);
    expect(await balanceOf(artistId)).toEqual({
      pendingCents: 0,
      availableCents: 6_600,
      paidCents: 0,
    });

    // Repasse: até o disponível, a partir de R$ 50, auditado
    await expect(
      registerArtistPayout(admin, artistId, {
        amountCents: 7_000,
        paidOn: "2026-01-02",
        reference: "E123",
      }),
    ).rejects.toThrow("maior que o saldo");
    const payoutId = await registerArtistPayout(admin, artistId, {
      amountCents: 6_000,
      paidOn: "2026-01-02",
      reference: "E00000000202601021200abc",
    });
    expect(await balanceOf(artistId)).toEqual({
      pendingCents: 0,
      availableCents: 600,
      paidCents: 6_000,
    });
    const statement = await getArtistStatement(admin, artistId);
    expect(statement.payouts).toEqual([
      expect.objectContaining({
        id: payoutId,
        amountCents: 6_000,
        paidOn: "2026-01-02",
        recordedBy: admin.id,
      }),
    ]);
    expect(statement.entries.map((e) => e.type)).toEqual(
      expect.arrayContaining(["CREDITO_PENDENTE", "DISPONIVEL", "REPASSE"]),
    );
    expect(statement.entries).toHaveLength(7);
    const [audit] = await db.query(
      `SELECT actor_id, after FROM audit_logs WHERE action = 'payout.repasse_registrado' AND entity_id = $1`,
      [artistId],
    );
    expect(audit).toMatchObject({
      actor_id: admin.id,
      after: { payoutId, amountCents: 6_000 },
    });
    expect((await getArtistBalances(admin)).get(artistId)).toEqual(
      await balanceOf(artistId),
    );
  });

  it("cancelamento e reembolso estornam a comissão uma vez", async () => {
    const artistId = randomUUID();
    const canceled = await invoice(artistId, [10_000]);
    const refunded = await invoice(artistId, [5_000]);
    const cancel: PedidoCanceladoV1 = {
      orderId: canceled,
      number: 1,
      customerId: randomUUID(),
      previousStatus: "FATURADO",
      paid: true,
      totalCents: 10_000,
      couponCode: null,
      reason: "Cancelado pelo cliente.",
      actorId: randomUUID(),
    };
    await publish("pedido.cancelado", 1, cancel);
    await publish("pedido.cancelado", 1, cancel);
    await setStatus(refunded, "REEMBOLSADO");
    expect(await balanceOf(artistId)).toEqual({
      pendingCents: 0,
      availableCents: 0,
      paidCents: 0,
    });
    const types: { type: string }[] = await db.query(
      `SELECT type FROM ledger_entries WHERE artist_id = $1 ORDER BY type`,
      [artistId],
    );
    expect(types.map((t) => t.type)).toEqual([
      "CREDITO_PENDENTE",
      "CREDITO_PENDENTE",
      "ESTORNO",
      "ESTORNO",
    ]);
  });

  it("pedido só com produtos da casa não gera lançamento nem prazo", async () => {
    const orderId = await invoice(randomUUID(), []);
    const [{ count }] = await db.query(
      `SELECT count(*)::int AS count FROM commission_holds WHERE order_id = $1`,
      [orderId],
    );
    expect(count).toBe(0);
  });

  it("extrato e repasses são somente de inserção", async () => {
    await expect(db.query(`DELETE FROM ledger_entries`)).rejects.toThrow(
      "somente de inserção",
    );
    await expect(
      db.query(`UPDATE payouts SET amount_cents = 1`),
    ).rejects.toThrow("somente de inserção");
  });

  it("dois repasses simultâneos não passam do saldo", async () => {
    const artistId = randomUUID();
    const orderId = await invoice(artistId, [50_000]);
    await db.query(
      `UPDATE commission_holds SET release_at = now() - interval '1 minute' WHERE order_id = $1`,
      [orderId],
    );
    await releaseDueCommissions();
    const pay = () =>
      registerArtistPayout(admin, artistId, {
        amountCents: 10_000,
        paidOn: "2026-01-02",
        reference: "E-concorrente",
      });
    const results = await Promise.allSettled([pay(), pay()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await balanceOf(artistId)).toMatchObject({
      availableCents: 0,
      paidCents: 10_000,
    });
  });

  it("o artista vê só as próprias vendas por adesivo, sem as estornadas", async () => {
    const artistId = randomUUID();
    const lua = randomUUID();
    await invoice(artistId, [10_000, 5_000], lua);
    const canceled = await invoice(artistId, [20_000], lua);
    await publish("pedido.cancelado", 1, { orderId: canceled });
    await invoice(randomUUID(), [9_000], lua); // outro artista
    const me: CurrentUser = {
      id: artistId,
      email: "artista@exemplo.com",
      name: "Artista",
      roles: ["CLIENTE", "ARTISTA"],
      twoFactorEnabled: false,
    };
    const mine = await getMyArtistStatement(me);
    expect(mine.sales).toEqual([
      { productId: lua, productName: "Lua", units: 2, commissionCents: 3_000 },
    ]);
    expect(mine.balance.pendingCents).toBe(3_000);
    expect(mine.entries.every((e) => e.artistId === artistId)).toBe(true);
    await expect(
      getMyArtistStatement({ ...me, roles: ["CLIENTE"] }),
    ).rejects.toThrow("forbidden");
  });

  it("só ADMIN vê saldos e registra repasses", async () => {
    const operador = { ...admin, roles: ["OPERADOR_PRODUCAO" as const] };
    await expect(getArtistBalances(operador)).rejects.toThrow("forbidden");
    await expect(
      registerArtistPayout({ ...admin, twoFactorEnabled: false }, admin.id, {
        amountCents: 5_000,
        paidOn: "2026-01-02",
        reference: "E123",
      }),
    ).rejects.toThrow("two-factor");
  });
});
