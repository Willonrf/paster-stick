import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeArtistOnboarding } from "@/modules/creator";
import type { CurrentUser } from "@/modules/identity";
import { handleLocalStorageRequest } from "@/shared/storage";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { pngHeader } from "../../../tests/support/files";
import { inspectArtworkUpload, requestArtworkUpload } from ".";

let db: DataSource;
let dir: string;
const env = { ...process.env };

const artist: CurrentUser = {
  id: randomUUID(),
  email: "artista@exemplo.com",
  name: "Artista",
  roles: ["CLIENTE", "ARTISTA"],
  twoFactorEnabled: false,
};

beforeAll(async () => {
  db = await openTestDatabase();
  dir = await mkdtemp(join(tmpdir(), "artes-"));
  process.env.DATABASE_URL = databaseUrlOf(db);
  process.env.LOCAL_STORAGE_DIR = dir;
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
  await rm(dir, { recursive: true, force: true });
});

/** O navegador manda o arquivo para a URL assinada (rota /api/storage). */
async function browserPut(url: string, type: string, body: Uint8Array) {
  const full = new URL(url, "http://localhost:3000");
  return handleLocalStorageRequest(
    new Request(full, {
      method: "PUT",
      headers: { "Content-Type": type },
      body: Buffer.from(body),
    }),
    decodeURIComponent(full.pathname.replace("/api/storage/", "")),
  );
}

describe("upload direto da arte", () => {
  it("só depois do cadastro; o arquivo vai direto ao storage e é conferido", async () => {
    await expect(
      requestArtworkUpload(artist, { contentType: "image/png", size: 10 }),
    ).rejects.toThrow("Complete o cadastro");

    await completeArtistOnboarding(artist, {
      displayName: "Artista Upload",
      document: "529.982.247-25",
      pixKeyType: "CPF",
      pixKey: "529.982.247-25",
      acceptTerms: true,
    });
    const file = pngHeader(2000, 1516, 4096);
    const target = await requestArtworkUpload(artist, {
      contentType: "image/png",
      size: file.length,
    });
    expect((await browserPut(target.url, "image/png", file)).status).toBe(200);
    expect(
      await inspectArtworkUpload(artist, target.key, "RETANGULAR_PAISAGEM"),
    ).toMatchObject({
      kind: "PNG",
      size: 4096,
      width: 2000,
      height: 1516,
    });

    // Upload de tamanho diferente do assinado é recusado na porta
    const other = await requestArtworkUpload(artist, {
      contentType: "image/png",
      size: 10,
    });
    expect((await browserPut(other.url, "image/png", file)).status).toBe(403);
    await expect(
      inspectArtworkUpload(artist, other.key, "QUADRADO"),
    ).rejects.toThrow("não terminou");
  });
});
