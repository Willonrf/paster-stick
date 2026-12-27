import { Writable } from "node:stream";
import pino from "pino";
import { describe, expect, it } from "vitest";
import {
  currentLogContext,
  logMixin,
  logger,
  loggerFor,
  redact,
  requestIdOf,
  withLogContext,
  withRequestLog,
} from "./log";

function capture() {
  const lines: Record<string, unknown>[] = [];
  const sink = new Writable({
    write(chunk, _, done) {
      lines.push(JSON.parse(String(chunk)));
      done();
    },
  });
  return {
    lines,
    log: pino({ redact, mixin: logMixin, base: null, timestamp: false }, sink),
  };
}

describe("logger", () => {
  it("existe com nível silencioso nos testes e cria filhos por módulo", () => {
    expect(logger.level).toBe("silent");
    expect(loggerFor("payment").bindings()).toMatchObject({
      module: "payment",
    });
  });

  it("omite segredos e dados pessoais", () => {
    const { lines, log } = capture();
    log.info({ email: "a@b.com", order: { token: "x", id: 1 } }, "ok");
    expect(lines[0].email).toBe("[omitido]");
    expect(lines[0].order).toEqual({ token: "[omitido]", id: 1 });
  });
});

describe("contexto de correlação", () => {
  it("leva os campos a toda linha de dentro, somando os contextos aninhados", async () => {
    const { lines, log } = capture();
    await withLogContext({ requestId: "r1" }, async () => {
      log.info("fora do evento");
      await withLogContext({ eventId: "e1", attempt: 2 }, async () => {
        await Promise.resolve();
        log.info({ orderId: "o1" }, "dentro");
      });
    });
    log.info("depois");
    expect(lines).toEqual([
      { level: 30, requestId: "r1", msg: "fora do evento" },
      {
        level: 30,
        requestId: "r1",
        eventId: "e1",
        attempt: 2,
        orderId: "o1",
        msg: "dentro",
      },
      { level: 30, msg: "depois" },
    ]);
  });

  it("não deixa os campos de uma linha vazarem para a seguinte", async () => {
    const { lines, log } = capture();
    await withLogContext({ requestId: "r1" }, async () => {
      log.info({ method: "PIX" }, "primeira");
      log.info({ status: "APROVADO" }, "segunda");
    });
    expect(lines[1]).toEqual({
      level: 30,
      requestId: "r1",
      status: "APROVADO",
      msg: "segunda",
    });
  });

  it("usa o x-vercel-id como id da requisição, ou um UUID novo sem ele", () => {
    expect(requestIdOf(new Headers({ "x-vercel-id": "gru1::abc-123" }))).toBe(
      "gru1::abc-123",
    );
    expect(requestIdOf(new Headers({ "x-vercel-id": "x".repeat(300) }))).toBe(
      "x".repeat(200),
    );
    const generated = requestIdOf(new Headers());
    expect(generated).toMatch(/^[0-9a-f-]{36}$/);
    expect(requestIdOf(new Headers())).not.toBe(generated);
  });

  it("withRequestLog devolve o resultado com o requestId no contexto", async () => {
    const result = await withRequestLog(
      new Headers({ "x-vercel-id": "gru1::r9" }),
      async () => currentLogContext(),
    );
    expect(result).toEqual({ requestId: "gru1::r9" });
  });
});
