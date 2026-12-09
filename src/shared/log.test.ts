import { Writable } from "node:stream";
import pino from "pino";
import { describe, expect, it } from "vitest";
import { logger, loggerFor, redact } from "./log";

describe("logger", () => {
  it("existe com nível silencioso nos testes e cria filhos por módulo", () => {
    expect(logger.level).toBe("silent");
    expect(loggerFor("payment").bindings()).toMatchObject({
      module: "payment",
    });
  });

  it("omite segredos e dados pessoais", () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk, _, done) {
        lines.push(String(chunk));
        done();
      },
    });
    const log = pino({ redact }, sink);
    log.info({ email: "a@b.com", order: { token: "x", id: 1 } }, "ok");
    const line = JSON.parse(lines[0]);
    expect(line.email).toBe("[omitido]");
    expect(line.order).toEqual({ token: "[omitido]", id: 1 });
  });
});
