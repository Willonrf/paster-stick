import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import type { DomainEvent } from "@/shared/events";
import type { FunnelStep } from "../domain/funnel";
import { makeFunnel, type FunnelRepository } from "./funnel";

const manager = {} as EntityManager;

function setup(options: { failWrites?: boolean } = {}) {
  const counts = new Map<string, number>();
  const repository: FunnelRepository = {
    async increment(_m, day, step) {
      const key = `${day}|${step}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    },
    async totals(_m, firstDay) {
      const out: Partial<Record<FunnelStep, number>> = {};
      for (const [key, n] of counts) {
        const [day, step] = key.split("|") as [string, FunnelStep];
        if (day >= firstDay) out[step] = (out[step] ?? 0) + n;
      }
      return out;
    },
  };
  const funnel = makeFunnel({
    repository,
    read: async () => manager,
    write: async (run) => {
      if (options.failWrites) throw new Error("banco fora");
      return run(manager);
    },
    now: () => new Date("2026-12-27T15:00:00Z"),
  });
  return { funnel, counts };
}

const user = (roles: string[]) =>
  ({
    id: "u1",
    email: "a@b.com",
    name: "Ada",
    roles,
    twoFactorEnabled: true,
  }) as CurrentUser;

const event = (
  type: string,
  payload: unknown,
  occurredAt = new Date("2026-12-27T15:00:00Z"),
  version = 1,
): DomainEvent => ({
  id: "e1",
  type,
  version,
  occurredAt,
  aggregateId: "o1",
  payload,
});

describe("makeFunnel", () => {
  it("conta a etapa do site no dia de hoje", async () => {
    const { funnel, counts } = setup();
    await funnel.count("produto_visto");
    await funnel.count("produto_visto");
    expect(counts.get("2026-12-27|produto_visto")).toBe(2);
  });

  it("falha ao contar nunca chega à pessoa", async () => {
    const { funnel } = setup({ failWrites: true });
    await expect(funnel.count("checkout_aberto")).resolves.toBeUndefined();
  });

  it("conta pedido criado, pagamento gerado e pago pelos eventos, no dia do fato", async () => {
    const { funnel, counts } = setup();
    const [created, status] = funnel.handlers();
    const lateNight = new Date("2026-12-27T02:00:00Z"); // 26/12 em Brasília
    await created.handle(event("pedido.criado", {}, lateNight), manager);
    for (const to of ["AGUARDANDO_PAGAMENTO", "PAGO", "FATURADO", "ENVIADO"]) {
      await status.handle(event("pedido.status_alterado", { to }), manager);
    }
    expect(Object.fromEntries(counts)).toEqual({
      "2026-12-26|pedido_criado": 1,
      "2026-12-27|pagamento_gerado": 1,
      "2026-12-27|pago": 1,
    });
    expect(created.name).toBe("funnel.pedido_criado");
    expect(status.name).toBe("funnel.status_do_pedido");
  });

  it("recusa versão de evento que não conhece", async () => {
    const { funnel } = setup();
    const [created] = funnel.handlers();
    await expect(
      created.handle(event("pedido.criado", {}, undefined, 2), manager),
    ).rejects.toThrow("pedido.criado v2 não suportado");
  });

  it("o resumo é só do ADMIN e soma o período pedido", async () => {
    const { funnel, counts } = setup();
    counts.set("2026-12-27|produto_visto", 10);
    counts.set("2026-12-25|produto_visto", 5);
    counts.set("2026-12-01|produto_visto", 100);
    counts.set("2026-12-27|pago", 1);
    const week = await funnel.summary(user(["ADMIN"]), 7);
    expect(week.rows[0].count).toBe(15);
    expect(week.conversion).toBeCloseTo(1 / 15);
    expect((await funnel.summary(user(["ADMIN"]), 30)).rows[0].count).toBe(115);
    await expect(
      funnel.summary(user(["OPERADOR_PRODUCAO"]), 7),
    ).rejects.toThrow("Acesso negado");
  });
});
