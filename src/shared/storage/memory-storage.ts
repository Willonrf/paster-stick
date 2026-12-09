import { assertObjectKey, type FileStorage } from "./types";

/** Fake em memória para testes: `put` simula o upload do navegador. */
export function createMemoryStorage() {
  const files = new Map<string, { bytes: Uint8Array; contentType: string }>();
  const storage: FileStorage & {
    put(key: string, bytes: Uint8Array, contentType: string): void;
    files: typeof files;
  } = {
    files,
    put(key, bytes, contentType) {
      assertObjectKey(key);
      files.set(key, { bytes, contentType });
    },
    async uploadUrl({ key, contentType, size, expiresInSeconds = 600 }) {
      assertObjectKey(key);
      return {
        url: `memory://${key}?size=${size}`,
        method: "PUT",
        headers: { "Content-Type": contentType },
        expiresAt: new Date(Date.now() + expiresInSeconds * 1000),
      };
    },
    async downloadUrl(key) {
      return `memory://${key}`;
    },
    async head(key) {
      const file = files.get(key);
      return file
        ? { size: file.bytes.length, contentType: file.contentType }
        : null;
    },
    async read(key, range) {
      const file = files.get(key);
      if (!file) throw new Error(`Arquivo inexistente: ${key}`);
      return range ? file.bytes.slice(range.start, range.end + 1) : file.bytes;
    },
    async write(key, bytes, contentType) {
      assertObjectKey(key);
      files.set(key, { bytes, contentType });
    },
    async delete(key) {
      files.delete(key);
    },
  };
  return storage;
}
