import type { AddressInfo } from "node:net";
import { expect, it } from "vitest";
import { openTestDatabase } from "../../tests/support/database";
import { createHealthServer } from "./health";

it("/health cai para 503 quando o banco para", async () => {
  const db = await openTestDatabase();
  const server = createHealthServer({
    pingDatabase: () => db.query("SELECT 1"),
    lastBeatAt: () => Date.now(),
    metrics: () => Promise.resolve({}),
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const health = () => fetch(`http://127.0.0.1:${port}/health`);
  try {
    expect((await health()).status).toBe(200);
    await db.destroy();
    expect((await health()).status).toBe(503);
  } finally {
    server.close();
    if (db.isInitialized) await db.destroy();
  }
});
