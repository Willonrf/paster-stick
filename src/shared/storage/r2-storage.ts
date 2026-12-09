import { presignUrl } from "./sigv4";
import { assertObjectKey, type FileStorage } from "./types";

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  fetch?: typeof fetch;
  now?: () => Date;
}

/**
 * Cloudflare R2 pela API compatível com S3 (path-style, região "auto"). O
 * próprio servidor também fala com o R2 por URL assinada curta.
 */
export function createR2Storage(config: R2Config): FileStorage {
  const doFetch = config.fetch ?? fetch;
  const now = config.now ?? (() => new Date());
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const sign = (
    method: "GET" | "PUT" | "HEAD" | "DELETE",
    key: string,
    expiresInSeconds: number,
    extra: Pick<
      Parameters<typeof presignUrl>[0],
      "signedHeaders" | "query"
    > = {},
  ) => {
    assertObjectKey(key);
    return presignUrl({
      method,
      host,
      path: `/${config.bucket}/${key}`,
      region: "auto",
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
      expiresInSeconds,
      now: now(),
      ...extra,
    });
  };
  const fail = async (what: string, response: Response) => {
    throw new Error(
      `R2 ${what}: HTTP ${response.status} ${(await response.text()).slice(0, 200)}`,
    );
  };

  return {
    async uploadUrl({ key, contentType, size, expiresInSeconds = 600 }) {
      const headers = {
        "Content-Type": contentType,
        "Content-Length": String(size),
      };
      return {
        url: sign("PUT", key, expiresInSeconds, { signedHeaders: headers }),
        method: "PUT",
        // Content-Length o navegador manda sozinho (é o tamanho do arquivo)
        headers: { "Content-Type": contentType },
        expiresAt: new Date(now().getTime() + expiresInSeconds * 1000),
      };
    },

    async downloadUrl(key, { expiresInSeconds = 300, filename } = {}) {
      return sign("GET", key, expiresInSeconds, {
        query: filename
          ? {
              "response-content-disposition": `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"`,
            }
          : undefined,
      });
    },

    async head(key) {
      const response = await doFetch(sign("HEAD", key, 60), {
        method: "HEAD",
      });
      if (response.status === 404) return null;
      if (!response.ok) await fail("HEAD", response);
      return {
        size: Number(response.headers.get("content-length") ?? 0),
        contentType: response.headers.get("content-type"),
      };
    },

    async read(key, range) {
      const response = await doFetch(sign("GET", key, 60), {
        headers: range ? { Range: `bytes=${range.start}-${range.end}` } : {},
      });
      if (!response.ok) await fail("GET", response);
      return new Uint8Array(await response.arrayBuffer());
    },

    async write(key, bytes, contentType) {
      const headers = {
        "Content-Type": contentType,
        "Content-Length": String(bytes.length),
      };
      const response = await doFetch(
        sign("PUT", key, 60, { signedHeaders: headers }),
        {
          method: "PUT",
          headers: { "Content-Type": contentType },
          body: new Uint8Array(bytes),
        },
      );
      if (!response.ok) await fail("PUT", response);
    },
    async delete(key) {
      const response = await doFetch(sign("DELETE", key, 60), {
        method: "DELETE",
      });
      if (!response.ok && response.status !== 404) {
        await fail("DELETE", response);
      }
    },
  };
}
