import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { completeArtistOnboarding } from "@/modules/creator";
import { notificationHandlers } from "@/modules/notification";
import { dispatchBatch } from "@/shared/events";
import { createMemoryMailer } from "@/shared/mail";
import type { CurrentUser } from "@/modules/identity";
import { handleLocalStorageRequest } from "@/shared/storage";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { pngHeader, svgFile } from "../../../tests/support/files";
import {
  ARTWORK_LICENSE_VERSION,
  getMyArtwork,
  inspectArtworkUpload,
  listMyArtworks,
  requestArtworkUpload,
  resubmitArtwork,
  submitArtwork,
} from ".";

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

const mailer = createMemoryMailer();

/** Roda o worker (handlers de notificação) até a fila esvaziar. */
async function drain() {
  let failed = 0;
  for (;;) {
    const result = await dispatchBatch({
      dataSource: db,
      handlers: notificationHandlers({
        mailer,
        siteUrl: "https://loja.exemplo",
      }),
    });
    failed += result.failed + result.deadLettered;
    if (result.claimed === 0 || result.processed === 0) return failed;
  }
}

/** Pede a URL, manda o arquivo como o navegador e devolve a chave. */
async function upload(who: CurrentUser, body: Uint8Array, type: string) {
  const target = await requestArtworkUpload(who, {
    contentType: type,
    size: body.length,
  });
  expect((await browserPut(target.url, type, body)).status).toBe(200);
  return target.key;
}

describe("envio para a curadoria", () => {
  const terms = {
    authorshipDeclared: true,
    licenseVersion: ARTWORK_LICENSE_VERSION,
  };
  const other: CurrentUser = {
    ...artist,
    id: randomUUID(),
    email: "outra@exemplo.com",
  };

  it("envia, avisa equipe e artista, e só a dona vê a arte", async () => {
    // artista já cadastrado no teste anterior; uma conta ADMIN recebe o aviso
    await db.query(
      `INSERT INTO users (name, email, email_verified, roles) VALUES ('Cura Dora', 'curadoria@exemplo.com', true, '["ADMIN"]')`,
    );
    const key = await upload(artist, pngHeader(1465, 1465, 4096), "image/png");
    const input = {
      title: "  Cacto   zen ",
      description: "Um cacto meditando.",
      format: "QUADRADO",
      fileKey: key,
      ...terms,
    };
    await expect(
      submitArtwork(artist, { ...input, authorshipDeclared: false }),
    ).rejects.toThrow("autoria humana");
    await expect(
      submitArtwork(artist, { ...input, format: "REDONDO", fileKey: "x" }),
    ).rejects.toThrow("Arquivo não encontrado");

    const id = await submitArtwork(artist, input);
    // Duplo clique: mesmo arquivo devolve a mesma arte
    expect(await submitArtwork(artist, input)).toBe(id);

    expect(await listMyArtworks(artist)).toEqual([
      expect.objectContaining({
        id,
        title: "Cacto zen",
        status: "ENVIADA",
        submissions: 1,
        lastComment: null,
      }),
    ]);
    const mine = await getMyArtwork(artist, id);
    expect(mine.history).toEqual([
      expect.objectContaining({ from: "RASCUNHO", to: "ENVIADA" }),
    ]);
    expect(mine.files).toEqual([
      expect.objectContaining({
        number: 1,
        kind: "PNG",
        width: 1465,
        licenseVersion: ARTWORK_LICENSE_VERSION,
      }),
    ]);
    expect(mine.fileUrl).toContain("/api/storage/");

    // IDOR: outra pessoa não vê nem reenvia a arte
    expect(await listMyArtworks(other)).toEqual([]);
    await expect(getMyArtwork(other, id)).rejects.toThrow(
      "Arte não encontrada",
    );
    await expect(getMyArtwork(artist, "nao-e-uuid")).rejects.toThrow(
      "Arte não encontrada",
    );
    // Cliente sem o papel ARTISTA não entra
    await expect(
      listMyArtworks({ ...artist, roles: ["CLIENTE"] }),
    ).rejects.toThrow();

    expect(await drain()).toBe(0);
    expect(
      mailer.sent.filter((m) => m.to === artist.email).map((m) => m.subject),
    ).toEqual(["Sua arte “Cacto zen”: recebemos sua arte"]);
    expect(
      mailer.sent
        .filter((m) => m.to === "curadoria@exemplo.com")
        .map((m) => m.subject),
    ).toContain("Nova arte na curadoria: “Cacto zen”");
  });

  it("reenvio só depois de ajustes, com novo arquivo e termos", async () => {
    const id = await submitArtwork(artist, {
      title: "Lua",
      description: "",
      format: "REDONDO",
      fileKey: await upload(
        artist,
        svgFile('viewBox="0 0 124 124"'),
        "image/svg+xml",
      ),
      ...terms,
    });
    const newFile = () =>
      upload(artist, svgFile('viewBox="0 0 248 248"'), "image/svg+xml");
    let mine = await getMyArtwork(artist, id);
    await expect(
      resubmitArtwork(artist, {
        artworkId: id,
        version: mine.version,
        fileKey: await newFile(),
        ...terms,
      }),
    ).rejects.toThrow("Só dá para reenviar");

    // A curadoria (item seguinte) pede ajustes: simulado direto no banco
    await db.query(
      `UPDATE artworks SET status = 'AJUSTES_SOLICITADOS', version = version + 1 WHERE id = $1`,
      [id],
    );
    await db.query(
      `INSERT INTO artwork_status_history (artwork_id, from_status, to_status, comment, at) VALUES ($1, 'EM_REVISAO', 'AJUSTES_SOLICITADOS', 'Aumente o contraste', now())`,
      [id],
    );
    mine = await getMyArtwork(artist, id);
    await expect(
      resubmitArtwork(artist, {
        artworkId: id,
        version: mine.version - 1,
        fileKey: await newFile(),
        ...terms,
      }),
    ).rejects.toThrow("A arte mudou");
    await expect(
      resubmitArtwork(artist, {
        artworkId: id,
        version: mine.version,
        fileKey: await newFile(),
        authorshipDeclared: true,
        licenseVersion: "2020-01",
      }),
    ).rejects.toThrow("licença foi atualizada");
    // Arquivo fora da proporção do formato da arte é recusado
    await expect(
      resubmitArtwork(artist, {
        artworkId: id,
        version: mine.version,
        fileKey: await upload(
          artist,
          svgFile('viewBox="0 0 400 300"'),
          "image/svg+xml",
        ),
        ...terms,
      }),
    ).rejects.toThrow("proporção do formato Redondo");
    await expect(
      resubmitArtwork(other, {
        artworkId: id,
        version: mine.version,
        fileKey: await newFile(),
        ...terms,
      }),
    ).rejects.toThrow();

    await resubmitArtwork(artist, {
      artworkId: id,
      version: mine.version,
      fileKey: await newFile(),
      ...terms,
    });
    mine = await getMyArtwork(artist, id);
    expect(mine.status).toBe("EM_REVISAO");
    expect(mine.files.map((f) => f.number)).toEqual([1, 2]);
    expect(mine.history.at(-1)).toMatchObject({
      from: "AJUSTES_SOLICITADOS",
      to: "EM_REVISAO",
      actorId: artist.id,
    });
    const [summary] = (await listMyArtworks(artist)).filter((a) => a.id === id);
    expect(summary.lastComment).toBe("Aumente o contraste");

    mailer.sent.length = 0;
    expect(await drain()).toBe(0);
    expect(mailer.sent.map((m) => [m.to, m.subject])).toEqual(
      expect.arrayContaining([
        [artist.email, "Sua arte “Lua”: recebemos a nova versão"],
        ["curadoria@exemplo.com", "Arte reenviada: “Lua”"],
      ]),
    );
  });
});
