import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import { dispatchBatch, outboxEventBus } from "@/shared/events";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { countFunnelStep, funnelHandlers, getFunnelSummary } from ".";

let db: DataSource;
const env = { ...process.env };

const admin: CurrentUser = {
  id: "admin-1",
  email: "admin@exemplo.com",
  name: "Ada",
  roles: ["ADMIN"],
  twoFactorEnabled: true,
};

beforeAll(async () => {
  db = await openTestDatabase();
  process.env.DATABASE_URL = databaseUrlOf(db);
});

afterAll(async () => {
  await db.destroy();
  process.env = env;
});

const totals = async () =>
  Object.fromEntries(
    (await getFunnelSummary(admin, 7)).rows.map((r) => [r.step, r.count]),
  );

describe("funil de compra (U1)", () => {
  it("visitas simultâneas somam sem perder nenhuma, numa linha por dia e etapa", async () => {
    await Promise.all(
      Array.from({ length: 20 }, () => countFunnelStep("produto_visto")),
    );
    await countFunnelStep("item_adicionado");
    expect(await totals()).toMatchObject({
      produto_visto: 20,
      item_adicionado: 1,
    });
    const rows: { n: string }[] = await db.query(
      `SELECT count(*) AS n FROM funnel_daily WHERE step = 'produto_visto'`,
    );
    expect(rows[0].n).toBe("1");
  });

  it("as etapas do pedido vêm dos eventos, uma vez por pedido", async () => {
    const order = crypto.randomUUID();
    await db.transaction((manager) =>
      outboxEventBus.publish(manager, [
        {
          type: "pedido.criado",
          version: 1,
          aggregateId: order,
          payload: { orderId: order },
        },
        ...["AGUARDANDO_PAGAMENTO", "PAGO", "FATURADO"].map((to) => ({
          type: "pedido.status_alterado",
          version: 1,
          aggregateId: order,
          payload: { orderId: order, to },
        })),
      ]),
    );
    const handlers = funnelHandlers();
    await dispatchBatch({ dataSource: db, handlers });
    // Reentrega não conta de novo (processed_events)
    await db.query(`UPDATE outbox_events SET processed_at = NULL`);
    await dispatchBatch({ dataSource: db, handlers });

    expect(await totals()).toMatchObject({
      pedido_criado: 1,
      pagamento_gerado: 1,
      pago: 1,
    });
    const summary = await getFunnelSummary(admin, 7);
    expect(summary.conversion).toBe(1 / 20);
  });
});
