// Teste rápido do armazenamento configurado (R2 com as variáveis do .env):
// assina um upload, envia um arquivo pequeno como o navegador faria, lê de
// volta um trecho, confere o HEAD e apaga. Uso: npm run storage:check
import { randomUUID } from "node:crypto";
import { storageFromEnv, storageModeFromEnv } from "@/shared/storage";

const mode = storageModeFromEnv();
if (mode !== "r2") {
  console.error("Defina R2_ACCOUNT_ID e as outras variáveis R2_* no .env.");
  process.exit(1);
}

async function main() {
  const storage = storageFromEnv();
  const key = `verificacao/${randomUUID()}.txt`;
  const body = new TextEncoder().encode("Paster Stick: teste do R2\n");

  const target = await storage.uploadUrl({
    key,
    contentType: "text/plain",
    size: body.length,
    expiresInSeconds: 60,
  });
  const put = await fetch(target.url, {
    method: "PUT",
    headers: target.headers,
    body,
  });
  if (!put.ok) {
    throw new Error(`PUT recusado: HTTP ${put.status} ${await put.text()}`);
  }
  const head = await storage.head(key);
  const part = new TextDecoder().decode(
    await storage.read(key, { start: 0, end: 11 }),
  );
  await storage.delete(key);
  const gone = (await storage.head(key)) === null;
  console.log({ upload: put.status, head, leitura: part, apagado: gone });
  if (head?.size !== body.length || part !== "Paster Stick" || !gone) {
    process.exit(1);
  }
  console.log("R2 ok.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
