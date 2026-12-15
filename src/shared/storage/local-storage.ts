import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { assertObjectKey, type FileStorage } from "./types";

/**
 * Armazenamento em disco para desenvolvimento e E2E, no formato do R2: o
 * navegador faz PUT/GET em /api/storage/<chave> com URL assinada (HMAC).
 * Proibido no deploy de produção (ver storageFromEnv).
 */
export function createLocalStorage(config: { dir: string; secret: string }) {
  const key = createHash("sha256")
    .update(`local-storage:${config.secret}`)
    .digest();
  const sign = (parts: string[]) =>
    createHmac("sha256", key).update(parts.join("\n")).digest("base64url");
  const file = (objectKey: string) => {
    assertObjectKey(objectKey);
    return join(config.dir, objectKey);
  };
  const meta = (objectKey: string) => `${file(objectKey)}.meta.json`;
  const url = (objectKey: string, params: Record<string, string>) => {
    const query = new URLSearchParams(params);
    query.set("sig", sign([objectKey, ...Object.values(params)]));
    return `/api/storage/${objectKey}?${query}`;
  };
  const expiry = (seconds: number) =>
    String(Math.floor(Date.now() / 1000) + seconds);

  const storage: FileStorage = {
    async uploadUrl({
      key: objectKey,
      contentType,
      size,
      expiresInSeconds = 600,
    }) {
      assertObjectKey(objectKey);
      const exp = expiry(expiresInSeconds);
      return {
        url: url(objectKey, {
          op: "put",
          exp,
          size: String(size),
          type: contentType,
        }),
        method: "PUT",
        headers: { "Content-Type": contentType },
        expiresAt: new Date(Number(exp) * 1000),
      };
    },
    async downloadUrl(objectKey, { expiresInSeconds = 300, filename } = {}) {
      assertObjectKey(objectKey);
      return url(objectKey, {
        op: "get",
        exp: expiry(expiresInSeconds),
        name: filename ?? "",
      });
    },
    async head(objectKey) {
      try {
        const [info, data] = await Promise.all([
          stat(file(objectKey)),
          readFile(meta(objectKey), "utf8"),
        ]);
        return { size: info.size, contentType: JSON.parse(data).contentType };
      } catch {
        return null;
      }
    },
    async read(objectKey, range) {
      const bytes = new Uint8Array(await readFile(file(objectKey)));
      return range ? bytes.slice(range.start, range.end + 1) : bytes;
    },
    async write(objectKey, bytes, contentType) {
      await mkdir(dirname(file(objectKey)), { recursive: true });
      await writeFile(file(objectKey), bytes);
      await writeFile(meta(objectKey), JSON.stringify({ contentType }));
    },
    async delete(objectKey) {
      await rm(file(objectKey), { force: true });
      await rm(meta(objectKey), { force: true });
    },
  };

  const valid = (objectKey: string, params: URLSearchParams, op: string) => {
    const fields =
      op === "put" ? ["op", "exp", "size", "type"] : ["op", "exp", "name"];
    const expected = Buffer.from(
      sign([objectKey, ...fields.map((f) => params.get(f) ?? "")]),
    );
    const given = Buffer.from(params.get("sig") ?? "");
    return (
      params.get("op") === op &&
      Number(params.get("exp")) * 1000 > Date.now() &&
      given.length === expected.length &&
      timingSafeEqual(given, expected)
    );
  };

  /** Responde ao PUT/GET do navegador em /api/storage/<chave>. */
  async function handle(request: Request, objectKey: string) {
    const params = new URL(request.url).searchParams;
    try {
      assertObjectKey(objectKey);
    } catch {
      return new Response("Chave inválida", { status: 400 });
    }
    if (request.method === "PUT") {
      if (!valid(objectKey, params, "put")) {
        return new Response("Assinatura inválida ou vencida", { status: 403 });
      }
      if (request.headers.get("content-type") !== params.get("type")) {
        return new Response("Tipo diferente do assinado", { status: 403 });
      }
      const body = new Uint8Array(await request.arrayBuffer());
      if (body.length !== Number(params.get("size"))) {
        return new Response("Tamanho diferente do assinado", { status: 403 });
      }
      await mkdir(dirname(file(objectKey)), { recursive: true });
      await writeFile(file(objectKey), body);
      await writeFile(
        meta(objectKey),
        JSON.stringify({ contentType: params.get("type") }),
      );
      return new Response(null, { status: 200 });
    }
    if (request.method === "GET") {
      if (!valid(objectKey, params, "get")) {
        return new Response("Assinatura inválida ou vencida", { status: 403 });
      }
      const info = await storage.head(objectKey);
      if (!info) return new Response("Não encontrado", { status: 404 });
      const name = params.get("name");
      return new Response(Buffer.from(await storage.read(objectKey)), {
        headers: {
          "Content-Type": info.contentType ?? "application/octet-stream",
          "X-Content-Type-Options": "nosniff",
          // Um SVG aberto direto não roda script no domínio da aplicação
          "Content-Security-Policy": "sandbox",
          ...(name
            ? {
                "Content-Disposition": `attachment; filename="${name.replace(/[^\w.-]/g, "_")}"`,
              }
            : {}),
        },
      });
    }
    return new Response("Método não permitido", { status: 405 });
  }

  return { storage, handle };
}
