import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import {
  completesWithin,
  createHealthServer,
  isHealthy,
  MAX_SILENCE_MS,
  type HealthServerOptions,
} from "./health";

const TOKEN = "t".repeat(40);
const NOW = 1_000_000_000;

describe("decisão de saúde", () => {
  it("saudável com banco no ar e batida recente", () => {
    expect(
      isHealthy({ databaseOk: true, lastBeatAt: NOW - 1_000, now: NOW }),
    ).toBe(true);
    expect(
      isHealthy({
        databaseOk: true,
        lastBeatAt: NOW - MAX_SILENCE_MS,
        now: NOW,
      }),
    ).toBe(true);
  });

  it("doente sem banco ou com o worker em silêncio há mais de 2 min", () => {
    expect(isHealthy({ databaseOk: false, lastBeatAt: NOW, now: NOW })).toBe(
      false,
    );
    expect(
      isHealthy({
        databaseOk: true,
        lastBeatAt: NOW - MAX_SILENCE_MS - 1,
        now: NOW,
      }),
    ).toBe(false);
  });

  it("consulta que falha ou demora conta como banco fora", async () => {
    expect(await completesWithin(() => Promise.resolve(1), 50)).toBe(true);
    expect(
      await completesWithin(() => Promise.reject(new Error("x")), 50),
    ).toBe(false);
    expect(await completesWithin(() => new Promise(() => {}), 20)).toBe(false);
  });
});

describe("servidor de saúde", () => {
  let server: Server | undefined;
  afterEach(() => server?.close());

  async function start(options: Partial<HealthServerOptions> = {}) {
    server = createHealthServer({
      pingDatabase: () => Promise.resolve(),
      lastBeatAt: () => NOW,
      now: () => NOW,
      metricsToken: TOKEN,
      metrics: () => Promise.resolve({ ready: 0 }),
      databaseTimeoutMs: 50,
      ...options,
    });
    await new Promise<void>((resolve) => server!.listen(0, resolve));
    const { port } = server.address() as AddressInfo;
    return (path: string, init?: RequestInit) =>
      fetch(`http://127.0.0.1:${port}${path}`, init);
  }

  it("/health responde 200 saudável, sem corpo", async () => {
    const get = await start();
    const response = await get("/health");
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("");
  });

  it("/health responde 503 com o banco fora ou lento", async () => {
    const down = await start({
      pingDatabase: () => Promise.reject(new Error("ECONNREFUSED")),
    });
    expect((await down("/health")).status).toBe(503);
    server?.close();
    const slow = await start({ pingDatabase: () => new Promise(() => {}) });
    expect((await slow("/health")).status).toBe(503);
  });

  it("/health responde 503 com o loop parado", async () => {
    const get = await start({ lastBeatAt: () => NOW - MAX_SILENCE_MS - 1 });
    expect((await get("/health")).status).toBe(503);
  });

  it("/metrics exige o token e some sem ele", async () => {
    const get = await start();
    expect((await get("/metrics")).status).toBe(401);
    const ok = await get("/metrics", {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ ready: 0 });
    server?.close();
    const off = await start({ metricsToken: undefined });
    expect((await off("/metrics")).status).toBe(404);
    expect((await off("/outra")).status).toBe(404);
  });

  it("/metrics responde 503 se a consulta falha", async () => {
    const get = await start({ metrics: () => Promise.reject(new Error("x")) });
    const response = await get("/metrics", {
      headers: { authorization: `Bearer ${TOKEN}` },
    });
    expect(response.status).toBe(503);
  });
});
