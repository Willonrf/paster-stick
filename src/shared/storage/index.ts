import { createLocalStorage } from "./local-storage";
import { createR2Storage } from "./r2-storage";
import type { FileStorage } from "./types";

export { createMemoryStorage } from "./memory-storage";
export {
  FILE_KIND_TYPES,
  detectFileKind,
  pdfPageSize,
  pngInfo,
  svgSize,
  type FileKind,
} from "./inspect";
export { createR2Storage } from "./r2-storage";
export { createLocalStorage } from "./local-storage";
export {
  assertObjectKey,
  type FileStorage,
  type StoredObject,
  type UploadTarget,
} from "./types";

type Env = Record<string, string | undefined>;

let local: ReturnType<typeof createLocalStorage> | undefined;
let chosen: FileStorage | undefined;

const localFor = (env: Env) =>
  (local ??= createLocalStorage({
    dir: env.LOCAL_STORAGE_DIR ?? ".storage",
    secret: env.BETTER_AUTH_SECRET ?? "desenvolvimento",
  }));

/** Qual armazenamento vale: R2 com credenciais; local em dev e no E2E. */
export function storageModeFromEnv(env: Env = process.env): "r2" | "local" {
  if (env.FILE_STORAGE === "local") {
    if (env.VERCEL_ENV === "production") {
      throw new Error("FILE_STORAGE=local é proibido no deploy de produção.");
    }
    return "local";
  }
  if (env.R2_ACCOUNT_ID) return "r2";
  if (env.NODE_ENV === "production") {
    throw new Error("R2_ACCOUNT_ID não definida em produção.");
  }
  return "local";
}

/** Armazenamento do ambiente (lido na primeira vez que alguém usa). */
export function storageFromEnv(env: Env = process.env): FileStorage {
  if (chosen && env === process.env) return chosen;
  const required = (name: string) => {
    const value = env[name];
    if (!value) throw new Error(`${name} não definida.`);
    return value;
  };
  const storage =
    storageModeFromEnv(env) === "local"
      ? localFor(env).storage
      : createR2Storage({
          accountId: required("R2_ACCOUNT_ID"),
          accessKeyId: required("R2_ACCESS_KEY_ID"),
          secretAccessKey: required("R2_SECRET_ACCESS_KEY"),
          bucket: required("R2_BUCKET"),
        });
  if (env === process.env) chosen = storage;
  return storage;
}

/** PUT/GET do armazenamento local; 404 quando o ambiente usa o R2. */
export async function handleLocalStorageRequest(
  request: Request,
  key: string,
): Promise<Response> {
  if (storageModeFromEnv() !== "local") {
    return new Response("Não encontrado", { status: 404 });
  }
  return localFor(process.env).handle(request, key);
}
