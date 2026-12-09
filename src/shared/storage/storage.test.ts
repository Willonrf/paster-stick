import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createLocalStorage, createR2Storage, storageModeFromEnv } from ".";

describe("armazenamento local (dev e E2E)", () => {
  let dir: string;
  let local: ReturnType<typeof createLocalStorage>;
  const base = "http://localhost:3000";

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "storage-"));
    local = createLocalStorage({ dir, secret: "teste" });
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  const put = (url: string, body: string, type = "image/png") =>
    local.handle(
      new Request(base + url, {
        method: "PUT",
        headers: { "Content-Type": type },
        body,
      }),
      decodeURIComponent(new URL(base + url).pathname.slice(13)),
    );

  it("aceita o PUT assinado, guarda e serve pelo GET assinado", async () => {
    const { storage } = local;
    const target = await storage.uploadUrl({
      key: "artes/u1/a.png",
      contentType: "image/png",
      size: 4,
    });
    expect(target.url.startsWith("/api/storage/artes/u1/a.png?")).toBe(true);
    expect((await put(target.url, "abcd")).status).toBe(200);
    expect(await storage.head("artes/u1/a.png")).toEqual({
      size: 4,
      contentType: "image/png",
    });
    expect(
      new TextDecoder().decode(
        await storage.read("artes/u1/a.png", { start: 1, end: 2 }),
      ),
    ).toBe("bc");

    const url = await storage.downloadUrl("artes/u1/a.png", {
      filename: "minha arte.png",
    });
    const response = await local.handle(
      new Request(base + url),
      "artes/u1/a.png",
    );
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("abcd");
    expect(response.headers.get("content-disposition")).toBe(
      'attachment; filename="minha_arte.png"',
    );
    expect(response.headers.get("content-security-policy")).toBe("sandbox");

    await storage.delete("artes/u1/a.png");
    expect(await storage.head("artes/u1/a.png")).toBeNull();
  });

  it("recusa assinatura alterada, tamanho ou tipo diferentes e outra chave", async () => {
    const target = await local.storage.uploadUrl({
      key: "artes/u1/b.png",
      contentType: "image/png",
      size: 4,
    });
    expect((await put(target.url, "abcde")).status).toBe(403);
    expect((await put(target.url, "abcd", "image/svg+xml")).status).toBe(403);
    expect(
      (await put(target.url.replace("size=4", "size=5"), "abcde")).status,
    ).toBe(403);
    expect(
      (await put(target.url.replace("/u1/b.png", "/u2/b.png"), "abcd")).status,
    ).toBe(403);
    // Assinatura de upload não serve para baixar
    const get = await local.handle(
      new Request(base + target.url),
      "artes/u1/b.png",
    );
    expect(get.status).toBe(403);
    expect(await local.storage.head("artes/u1/b.png")).toBeNull();
  });

  it("o servidor grava direto no disco, com o tipo", async () => {
    const { storage } = local;
    await storage.write(
      "derivados/s1/a.png",
      new Uint8Array([1, 2]),
      "image/png",
    );
    expect(await storage.head("derivados/s1/a.png")).toEqual({
      size: 2,
      contentType: "image/png",
    });
  });

  it("recusa URL vencida e chave com ..", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-08T12:00:00Z") });
    const target = await local.storage.uploadUrl({
      key: "artes/u1/c.png",
      contentType: "image/png",
      size: 1,
      expiresInSeconds: 60,
    });
    vi.setSystemTime(new Date("2026-12-08T12:02:00Z"));
    expect((await put(target.url, "a")).status).toBe(403);
    vi.useRealTimers();
    await expect(
      local.storage.uploadUrl({
        key: "artes/../segredo",
        contentType: "image/png",
        size: 1,
      }),
    ).rejects.toThrow("Chave de arquivo inválida");
  });
});

describe("Cloudflare R2", () => {
  const calls: { url: string; init?: RequestInit }[] = [];
  const responses: Response[] = [];
  const r2 = createR2Storage({
    accountId: "conta",
    accessKeyId: "id",
    secretAccessKey: "segredo",
    bucket: "artes",
    now: () => new Date("2026-12-08T12:00:00Z"),
    fetch: (async (url: string, init?: RequestInit) => {
      calls.push({ url, init });
      return responses.shift()!;
    }) as typeof fetch,
  });

  it("assina o PUT com tipo e tamanho; o navegador manda o tipo", async () => {
    const target = await r2.uploadUrl({
      key: "artes/u1/a.png",
      contentType: "image/png",
      size: 1234,
    });
    const url = new URL(target.url);
    expect(url.host).toBe("conta.r2.cloudflarestorage.com");
    expect(url.pathname).toBe("/artes/artes/u1/a.png");
    expect(url.searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-length;content-type;host",
    );
    expect(url.searchParams.get("X-Amz-Expires")).toBe("600");
    expect(target.headers).toEqual({ "Content-Type": "image/png" });
  });

  it("HEAD, leitura parcial e exclusão por URL assinada curta", async () => {
    responses.push(
      new Response(null, {
        status: 200,
        headers: { "content-length": "99", "content-type": "image/png" },
      }),
      new Response(null, { status: 404 }),
      new Response("abc", { status: 206 }),
      new Response(null, { status: 204 }),
      new Response(null, { status: 404 }),
    );
    expect(await r2.head("artes/u1/a.png")).toEqual({
      size: 99,
      contentType: "image/png",
    });
    expect(await r2.head("artes/u1/x.png")).toBeNull();
    expect(
      new TextDecoder().decode(
        await r2.read("artes/u1/a.png", { start: 0, end: 2 }),
      ),
    ).toBe("abc");
    expect(calls.at(-1)?.init?.headers).toEqual({ Range: "bytes=0-2" });
    await r2.delete("artes/u1/a.png");
    await r2.delete("artes/u1/a.png"); // já apagado: tudo bem
    expect(calls.map((c) => c.init?.method ?? "GET")).toEqual([
      "HEAD",
      "HEAD",
      "GET",
      "DELETE",
      "DELETE",
    ]);
  });

  it("o servidor grava por PUT assinado com tipo e tamanho", async () => {
    responses.push(new Response(null, { status: 200 }));
    await r2.write(
      "derivados/s1/vitrine.webp",
      new Uint8Array(5),
      "image/webp",
    );
    const call = calls.at(-1)!;
    expect(call.init?.method).toBe("PUT");
    expect(new URL(call.url).searchParams.get("X-Amz-SignedHeaders")).toBe(
      "content-length;content-type;host",
    );
    responses.push(new Response("no", { status: 403 }));
    await expect(
      r2.write("derivados/s1/vitrine.webp", new Uint8Array(5), "image/webp"),
    ).rejects.toThrow("R2 PUT: HTTP 403");
  });

  it("erro do R2 vira exceção com o status", async () => {
    responses.push(new Response("AccessDenied", { status: 403 }));
    await expect(r2.read("artes/u1/a.png")).rejects.toThrow("HTTP 403");
  });

  it("download com nome força o anexo", async () => {
    const url = new URL(
      await r2.downloadUrl("artes/u1/a.png", { filename: "arte final.png" }),
    );
    expect(url.searchParams.get("response-content-disposition")).toBe(
      'attachment; filename="arte_final.png"',
    );
    expect(url.searchParams.get("X-Amz-Expires")).toBe("300");
  });
});

describe("escolha do armazenamento", () => {
  it("R2 com credenciais; local em dev; produção exige o R2", () => {
    expect(storageModeFromEnv({ R2_ACCOUNT_ID: "x" })).toBe("r2");
    expect(storageModeFromEnv({ NODE_ENV: "development" })).toBe("local");
    expect(
      storageModeFromEnv({ NODE_ENV: "production", FILE_STORAGE: "local" }),
    ).toBe("local");
    expect(() => storageModeFromEnv({ NODE_ENV: "production" })).toThrow(
      "R2_ACCOUNT_ID",
    );
    expect(() =>
      storageModeFromEnv({ FILE_STORAGE: "local", VERCEL_ENV: "production" }),
    ).toThrow("proibido");
  });
});
