import type { DataSource, EntityManager } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { openTestDatabase } from "../../../tests/support/database";
import { currentLogContext, type LogContext } from "../log";
import { dispatchBatch } from "./dispatcher";
import { outboxEventBus } from "./outbox";
import { OutboxEventSchema, ProcessedEventSchema } from "./outbox.schema";
import type { DomainEvent, EventHandler, NewEvent } from "./types";

let db: DataSource;

beforeAll(async () => {
  db = await openTestDatabase();
  await db.query(`CREATE TABLE effects (event_id uuid, handler text)`);
});

afterAll(async () => {
  await db.destroy();
});

beforeEach(async () => {
  await db.query(
    `TRUNCATE outbox_events, processed_events, effects RESTART IDENTITY`,
  );
});

const event = (overrides: Partial<NewEvent> = {}): NewEvent => ({
  type: "teste.ocorrido",
  version: 1,
  aggregateId: "agg-1",
  payload: { valor: 1 },
  ...overrides,
});

function publish(...events: NewEvent[]) {
  return db.transaction((manager) => outboxEventBus.publish(manager, events));
}

/** Handler que grava um efeito no banco, na transação recebida. */
function recording(
  name: string,
  behavior: (event: DomainEvent) => void = () => {},
): EventHandler {
  return {
    name,
    eventType: "teste.ocorrido",
    async handle(e: DomainEvent, manager: EntityManager) {
      await manager.query(`INSERT INTO effects VALUES ($1, $2)`, [e.id, name]);
      behavior(e);
    },
  };
}

const effects = (): Promise<{ event_id: string; handler: string }[]> =>
  db.query(`SELECT event_id, handler FROM effects ORDER BY handler`);

const outbox = () => db.manager.find(OutboxEventSchema);

/** Relógio simulado sempre depois da publicação (que usa o horário real). */
const future = () => new Date(Date.now() + 10_000);

describe("outboxEventBus.publish", () => {
  it("grava o evento junto com a transação do agregado", async () => {
    await publish(event({ payload: { pedido: 42 } }));
    const [row] = await outbox();
    expect(row).toMatchObject({
      type: "teste.ocorrido",
      version: 1,
      aggregateId: "agg-1",
      payload: { pedido: 42 },
      attempts: 0,
      processedAt: null,
    });
  });

  it("descarta o evento se a transação for desfeita", async () => {
    await expect(
      db.transaction(async (manager) => {
        await outboxEventBus.publish(manager, [event()]);
        throw new Error("falha no agregado");
      }),
    ).rejects.toThrow("falha no agregado");
    expect(await outbox()).toHaveLength(0);
  });

  it("exige uma transação ativa", async () => {
    await expect(outboxEventBus.publish(db.manager, [event()])).rejects.toThrow(
      "dentro da transação",
    );
  });

  it("não faz nada sem eventos", async () => {
    await outboxEventBus.publish(db.manager, []);
    expect(await outbox()).toHaveLength(0);
  });
});

describe("dispatchBatch", () => {
  it("entrega a todos os handlers inscritos e marca como processado", async () => {
    await publish(event(), event({ type: "outro.tipo" }));
    const result = await dispatchBatch({
      dataSource: db,
      handlers: [recording("a"), recording("b")],
    });

    expect(result).toEqual({
      claimed: 2,
      processed: 2,
      failed: 0,
      deadLettered: 0,
    });
    expect((await effects()).map((e) => e.handler)).toEqual(["a", "b"]);
    expect((await outbox()).every((e) => e.processedAt !== null)).toBe(true);
    expect(await db.manager.count(ProcessedEventSchema)).toBe(2);
  });

  it("avisa o progresso a cada handler concluído, mesmo com falha", async () => {
    await publish(event(), event());
    let beats = 0;
    await dispatchBatch({
      dataSource: db,
      handlers: [
        recording("a"),
        recording("b", () => {
          throw new Error("falhou");
        }),
      ],
      onProgress: () => (beats += 1),
    });
    expect(beats).toBe(4);
  });

  it("no retry, roda de novo só o handler que falhou", async () => {
    await publish(event());
    let failB = true;
    const handlers = [
      recording("a"),
      recording("b", () => {
        if (failB) throw new Error("e-mail indisponível");
      }),
    ];
    const t0 = future();

    const first = await dispatchBatch({
      dataSource: db,
      handlers,
      now: () => t0,
    });
    expect(first.failed).toBe(1);
    const [failed] = await outbox();
    expect(failed.attempts).toBe(1);
    expect(failed.lastError).toContain("b: e-mail indisponível");
    expect(failed.availableAt).toEqual(new Date(t0.getTime() + 1_000));
    // efeito do handler que falhou foi desfeito junto com a transação dele
    expect((await effects()).map((e) => e.handler)).toEqual(["a"]);

    // antes do backoff vencer, nada é reprocessado
    const early = await dispatchBatch({
      dataSource: db,
      handlers,
      now: () => new Date(t0.getTime() + 500),
    });
    expect(early.claimed).toBe(0);

    failB = false;
    const second = await dispatchBatch({
      dataSource: db,
      handlers,
      now: () => new Date(t0.getTime() + 1_000),
    });
    expect(second.processed).toBe(1);
    expect((await effects()).map((e) => e.handler)).toEqual(["a", "b"]);
    const [done] = await outbox();
    expect(done.lastError).toBeNull();
  });

  it("move para a dead letter após o limite de tentativas", async () => {
    await publish(event());
    const errors: string[] = [];
    let clock = future().getTime();
    const options = {
      dataSource: db,
      maxAttempts: 3,
      handlers: [
        recording("quebrado", () => {
          throw "falha sem Error";
        }),
      ],
      now: () => new Date(clock),
      onError: (_e: DomainEvent, h: EventHandler) => errors.push(h.name),
    };

    for (let i = 0; i < 3; i++) {
      await dispatchBatch(options);
      clock += 3_600_000;
    }
    const [dead] = await outbox();
    expect(dead.attempts).toBe(3);
    expect(dead.deadLetteredAt).not.toBeNull();
    expect(dead.lastError).toBe("quebrado: falha sem Error");
    expect(errors).toEqual(["quebrado", "quebrado", "quebrado"]);

    clock += 3_600_000;
    expect((await dispatchBatch(options)).claimed).toBe(0);
  });

  it("devolve à fila o evento cujo aluguel venceu (worker caiu)", async () => {
    await publish(event());
    const t0 = future().getTime();
    // simula um worker que reservou e morreu antes de processar
    const [row] = await outbox();
    await db.manager.update(OutboxEventSchema, row.id, {
      availableAt: new Date(t0 + 60_000),
    });

    const during = await dispatchBatch({
      dataSource: db,
      handlers: [recording("a")],
      now: () => new Date(t0 + 30_000),
    });
    expect(during.claimed).toBe(0);

    const after = await dispatchBatch({
      dataSource: db,
      handlers: [recording("a")],
      now: () => new Date(t0 + 60_000),
    });
    expect(after.processed).toBe(1);
  });

  it("não repete o efeito de um handler já registrado", async () => {
    await publish(event());
    const [row] = await outbox();
    await db.manager.insert(ProcessedEventSchema, {
      eventId: row.id,
      handler: "a",
    });

    const result = await dispatchBatch({
      dataSource: db,
      handlers: [recording("a")],
    });
    expect(result.processed).toBe(1);
    expect(await effects()).toHaveLength(0);
  });

  it("dois workers concorrentes processam cada evento uma única vez", async () => {
    await publish(
      ...Array.from({ length: 60 }, (_, i) => event({ payload: { i } })),
    );
    const handlers = [recording("a")];
    const run = () => dispatchBatch({ dataSource: db, handlers, batchSize: 7 });

    let totals = 0;
    for (;;) {
      const [x, y] = await Promise.all([run(), run()]);
      if (x.claimed + y.claimed === 0) break;
      totals += x.processed + y.processed;
    }

    expect(totals).toBe(60);
    const rows: { n: string; distinct: string }[] = await db.query(
      `SELECT count(*) AS n, count(DISTINCT event_id) AS distinct FROM effects`,
    );
    expect(rows[0]).toEqual({ n: "60", distinct: "60" });
  });

  it("entrega cada handler no contexto de log do evento, com a tentativa", async () => {
    await publish(event({ aggregateId: "pedido-7" }));
    const [row] = await outbox();
    const seen: LogContext[] = [];
    const failures: { context: LogContext; attempt: number }[] = [];
    const handlers: EventHandler[] = [
      recording("a", () => seen.push(currentLogContext())),
      recording("b", () => {
        throw new Error("falhou");
      }),
    ];
    const onError = (
      _e: DomainEvent,
      _h: EventHandler,
      _error: unknown,
      attempt: number,
    ) => failures.push({ context: currentLogContext(), attempt });

    await dispatchBatch({ dataSource: db, handlers, onError });
    await dispatchBatch({ dataSource: db, handlers, onError, now: future });

    expect(seen[0]).toEqual({
      eventId: row.id,
      eventType: "teste.ocorrido",
      aggregateId: "pedido-7",
      handler: "a",
      attempt: 1,
    });
    expect(failures.map((f) => f.attempt)).toEqual([1, 2]);
    expect(failures[1].context).toMatchObject({
      aggregateId: "pedido-7",
      handler: "b",
      attempt: 2,
    });
    // Fora da entrega, nada de contexto
    expect(currentLogContext()).toEqual({});
  });

  it("recusa handlers com o mesmo nome", async () => {
    await expect(
      dispatchBatch({
        dataSource: db,
        handlers: [recording("a"), recording("a")],
      }),
    ).rejects.toThrow("Handler duplicado: a");
  });
});
