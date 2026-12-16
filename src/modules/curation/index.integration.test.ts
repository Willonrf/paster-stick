import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  attachHouseArt,
  createProduct,
  updateProduct,
  catalogHandlers,
  getArtistProducts,
  getProductByArtwork,
  listArtistsInStore,
  getProductForAdmin,
  publishProduct,
  unpublishProduct,
} from "@/modules/catalog";
import {
  completeArtistOnboarding,
  getPublicArtistBySlug,
  getPublicArtists,
} from "@/modules/creator";
import { notificationHandlers } from "@/modules/notification";
import { dispatchBatch } from "@/shared/events";
import { createMemoryMailer } from "@/shared/mail";
import type { CurrentUser } from "@/modules/identity";
import { handleLocalStorageRequest } from "@/shared/storage";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { pngHeader, realPng, svgFile } from "../../../tests/support/files";
import {
  ARTWORK_LICENSE_VERSION,
  getArtworkPrintFiles,
  getHouseArtFiles,
  requestHouseArtUpload,
  REVIEW_CHECKLIST,
  approveArtwork,
  curationHandlers,
  getArtworkForReview,
  getMyArtwork,
  getArtworkShowcase,
  countReviewQueues,
  listReviewQueue,
  rejectArtwork,
  requestArtworkChanges,
  startArtworkReview,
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
      handlers: [
        ...notificationHandlers({ mailer, siteUrl: "https://loja.exemplo" }),
        ...catalogHandlers(),
        ...curationHandlers(),
      ],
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
    const key = await upload(artist, await realPng(1465, 1465), "image/png");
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

    // Foto fora da proporção, enquadrada no editor: o recorte fica gravado
    const framing = {
      x: 500,
      y: 0,
      width: 2000,
      height: 2000,
      rotation: 90 as const,
    };
    const framed = await submitArtwork(artist, {
      ...input,
      title: "Cacto enquadrado",
      fileKey: await upload(artist, await realPng(2000, 3000), "image/png"),
      framing,
    });
    expect((await getMyArtwork(artist, framed)).files[0]).toMatchObject({
      width: 2000,
      height: 3000,
      framing,
    });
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

    // Ajustes pedidos direto no banco (o fluxo da curadoria tem teste próprio)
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

describe("curadoria no /adm", () => {
  const admin: CurrentUser = {
    id: randomUUID(),
    email: "admin@exemplo.com",
    name: "Admin",
    roles: ["ADMIN"],
    twoFactorEnabled: true,
  };
  const terms = {
    authorshipDeclared: true,
    licenseVersion: ARTWORK_LICENSE_VERSION,
  };
  const checklist = REVIEW_CHECKLIST.map((i) => i.id);
  const send = async (title: string) =>
    submitArtwork(artist, {
      title,
      description: "Arte para revisão",
      format: "QUADRADO",
      fileKey: await upload(
        artist,
        svgFile('viewBox="0 0 124 124"'),
        "image/svg+xml",
      ),
      ...terms,
    });
  const version = async (id: string) =>
    (await getArtworkForReview(admin, id))!.version;

  beforeAll(async () => {
    // O e-mail do artista vem do identity: a conta precisa existir
    await db.query(
      `INSERT INTO users (id, name, email, email_verified, roles) VALUES ($1, 'Artista', $2, true, '["CLIENTE","ARTISTA"]') ON CONFLICT DO NOTHING`,
      [artist.id, artist.email],
    );
  });

  it("só ADMIN com 2FA; fila mais antiga primeiro, com contagens", async () => {
    const first = await send("Primeira da fila");
    const second = await send("Segunda da fila");
    await expect(listReviewQueue(artist, "revisar")).rejects.toThrow();
    await expect(
      listReviewQueue({ ...admin, twoFactorEnabled: false }, "revisar"),
    ).rejects.toThrow();
    await expect(getArtworkForReview(artist, first)).rejects.toThrow();

    const { items, totals } = await listReviewQueue(admin, "revisar");
    const ids = items.map((i) => i.id);
    expect(ids.indexOf(first)).toBeLessThan(ids.indexOf(second));
    expect(items.find((i) => i.id === first)).toMatchObject({
      artistName: "Artista",
      artistEmail: artist.email,
      status: "ENVIADA",
    });
    expect(totals.revisar).toBeGreaterThanOrEqual(2);
    // Painel do /adm: as mesmas contagens, sem a lista
    expect(await countReviewQueues(admin)).toEqual(totals);
    await expect(countReviewQueues(artist)).rejects.toThrow();
    expect(await getArtworkForReview(admin, randomUUID())).toBeNull();
    expect(await getArtworkForReview(admin, "x")).toBeNull();

    const detail = (await getArtworkForReview(admin, first))!;
    expect(detail.files).toHaveLength(1);
    expect(detail.files[0].url).toContain("/api/storage/");
    expect(detail.previewUrl).toContain("/api/storage/");
  });

  it("aprova com checklist e variantes: evento, histórico e auditoria", async () => {
    const id = await send("Aprovada com preço");
    let v = await version(id);
    const variants = [
      { size: "8x8", material: "VINIL_BRILHO", priceCents: 1190 },
      { size: "12x12", material: "HOLOGRAFICO", priceCents: 2490 },
    ];
    // Aprovar exige a revisão iniciada
    await expect(
      approveArtwork(admin, { artworkId: id, version: v, checklist, variants }),
    ).rejects.toThrow();
    await startArtworkReview(admin, { artworkId: id, version: v });
    await expect(
      startArtworkReview(admin, { artworkId: id, version: v }),
    ).rejects.toThrow("A arte mudou");
    v = await version(id);
    await expect(
      approveArtwork(admin, {
        artworkId: id,
        version: v,
        checklist: checklist.slice(1),
        variants,
      }),
    ).rejects.toThrow("Confira todos os itens");
    await expect(
      approveArtwork(admin, {
        artworkId: id,
        version: v,
        checklist,
        variants: [{ size: "99x99", material: "OURO", priceCents: 100 }],
      }),
    ).rejects.toThrow("fora do catálogo");
    await approveArtwork(admin, {
      artworkId: id,
      version: v,
      checklist,
      variants,
    });

    const detail = (await getArtworkForReview(admin, id))!;
    expect(detail.status).toBe("APROVADA");
    expect(detail.approval).toEqual({ checklist, variants });
    expect(detail.history.map((h) => h.to)).toEqual([
      "ENVIADA",
      "EM_REVISAO",
      "APROVADA",
    ]);
    const [event] = await db.query(
      `SELECT payload FROM outbox_events WHERE type = 'arte.aprovada' AND aggregate_id = $1`,
      [id],
    );
    expect(event.payload).toMatchObject({
      artistId: artist.id,
      title: "Aprovada com preço",
      format: "QUADRADO",
      variants,
    });
    expect(event.payload.fileKey).toMatch(/^artes\//);
    const audit = await db.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY at`,
      [id],
    );
    expect(audit.map((a: { action: string }) => a.action)).toEqual([
      "curation.revisao_iniciada",
      "curation.arte_aprovada",
    ]);
    const queue = await listReviewQueue(admin, "aprovadas");
    expect(queue.items.map((i) => i.id)).toContain(id);
  });

  it("aprovada vira produto em rascunho; a arte acompanha a publicação", async () => {
    const id = await send("Cacto na loja");
    await startArtworkReview(admin, {
      artworkId: id,
      version: await version(id),
    });
    const variants = [
      { size: "5x5", material: "VINIL_FOSCO", priceCents: 790 },
      { size: "8x8", material: "VINIL_BRILHO", priceCents: 1190 },
    ];
    await approveArtwork(admin, {
      artworkId: id,
      version: await version(id),
      checklist,
      variants,
    });
    expect(await getProductByArtwork(id)).toBeNull(); // só no worker
    expect(await drain()).toBe(0);
    expect(await drain()).toBe(0); // reentrega não duplica

    const draft = (await getProductByArtwork(id))!;
    expect(draft).toMatchObject({ status: "RASCUNHO", slug: "cacto-na-loja" });
    const product = (await getProductForAdmin(admin, draft.id))!;
    expect(product).toMatchObject({
      name: "Cacto na loja",
      description: "Arte para revisão",
      format: "QUADRADO",
      artistId: artist.id,
      artworkId: id,
      // a vitrine gerada do envio vira a imagem padrão do produto
      imageUrl: `/imagens/artes/${id}`,
    });
    const showcase = (await getArtworkShowcase(id))!;
    expect(new TextDecoder().decode(showcase.bytes.slice(8, 12))).toBe("WEBP");
    expect(
      product.variants.map((v) => [v.sku, v.priceCents, v.active]),
    ).toEqual([
      ["PS-CACTO-NA-LOJA-5x5-VF", 790, true],
      ["PS-CACTO-NA-LOJA-8x8-VB", 1190, true],
    ]);
    const [{ count }] = await db.query(
      `SELECT COUNT(*)::int AS count FROM products WHERE artwork_id = $1`,
      [id],
    );
    expect(count).toBe(1);
    const [log] = await db.query(
      `SELECT actor_id FROM audit_logs WHERE entity_id = $1 AND action = 'catalog.produto_criado_da_arte'`,
      [draft.id],
    );
    expect(log).toEqual({ actor_id: null });

    mailer.sent.length = 0;
    await publishProduct(admin, draft.id);
    expect(await drain()).toBe(0);
    let detail = (await getArtworkForReview(admin, id))!;
    expect(detail.status).toBe("PUBLICADA");
    expect(detail.history.at(-1)).toMatchObject({
      from: "APROVADA",
      to: "PUBLICADA",
      actorId: null,
    });
    expect(mailer.sent.map((m) => m.subject)).toContain(
      "Sua arte “Cacto na loja”: sua arte está na loja",
    );

    await unpublishProduct(admin, draft.id);
    expect(await drain()).toBe(0);
    detail = (await getArtworkForReview(admin, id))!;
    expect(detail.status).toBe("DESPUBLICADA");
    await publishProduct(admin, draft.id);
    expect(await drain()).toBe(0);
    expect((await getArtworkForReview(admin, id))!.status).toBe("PUBLICADA");

    // Artistas Parceiros: perfil público + produtos à venda
    expect(await listArtistsInStore()).toContainEqual({
      artistId: artist.id,
      products: 1,
    });
    expect((await getArtistProducts(artist.id)).map((p) => p.slug)).toEqual([
      "cacto-na-loja",
    ]);
    const [profile] = await getPublicArtists([artist.id]);
    expect(profile).toEqual({
      userId: artist.id,
      slug: "artista-upload",
      displayName: "Artista Upload",
      bio: null,
      avatarUrl: null,
      socialLinks: {},
    });
    expect(await getPublicArtistBySlug("artista-upload")).toEqual(profile);
    expect(await getPublicArtistBySlug("Nada/../x")).toBeNull();
    expect(await getPublicArtists([])).toEqual([]);
    // Suspenso sai da loja (perfil), sem apagar nada
    await db.query(
      `UPDATE artist_profiles SET status = 'SUSPENSO' WHERE user_id = $1`,
      [artist.id],
    );
    try {
      expect(await getPublicArtists([artist.id])).toEqual([]);
      expect(await getPublicArtistBySlug("artista-upload")).toBeNull();
    } finally {
      await db.query(
        `UPDATE artist_profiles SET status = 'ATIVO' WHERE user_id = $1`,
        [artist.id],
      );
    }
  });

  it("pede ajustes, o artista reenvia e a curadoria rejeita com motivo", async () => {
    const id = await send("Vai e volta");
    await startArtworkReview(admin, {
      artworkId: id,
      version: await version(id),
    });
    await expect(
      requestArtworkChanges(admin, {
        artworkId: id,
        version: await version(id),
        comment: "  ",
      }),
    ).rejects.toThrow();
    await requestArtworkChanges(admin, {
      artworkId: id,
      version: await version(id),
      comment: "Aumente a sangria",
    });
    const mine = await getMyArtwork(artist, id);
    expect(mine.status).toBe("AJUSTES_SOLICITADOS");
    await resubmitArtwork(artist, {
      artworkId: id,
      version: mine.version,
      fileKey: await upload(
        artist,
        svgFile('viewBox="0 0 248 248"'),
        "image/svg+xml",
      ),
      ...terms,
    });

    await expect(
      rejectArtwork(admin, {
        artworkId: id,
        version: await version(id),
        reason: "QUALQUER",
        comment: "Não serve",
      }),
    ).rejects.toThrow("Escolha o motivo");
    await expect(
      rejectArtwork(admin, {
        artworkId: id,
        version: await version(id),
        reason: "PLAGIO",
        comment: "",
      }),
    ).rejects.toThrow("Explique o motivo");
    mailer.sent.length = 0;
    await rejectArtwork(admin, {
      artworkId: id,
      version: await version(id),
      reason: "PLAGIO",
      comment: "Igual a uma ilustração publicada em 2019.",
    });
    const detail = (await getArtworkForReview(admin, id))!;
    expect(detail.status).toBe("REJEITADA");
    expect(detail.history.at(-1)).toMatchObject({
      to: "REJEITADA",
      actorId: admin.id,
      reason: "PLAGIO",
      comment:
        "Plágio ou cópia de outra obra. Igual a uma ilustração publicada em 2019.",
    });
    expect(detail.files.map((f) => f.number)).toEqual([1, 2]);

    // REJEITADA é final
    await expect(
      startArtworkReview(admin, { artworkId: id, version: await version(id) }),
    ).rejects.toThrow();

    expect(await drain()).toBe(0);
    expect(mailer.sent.map((m) => m.to)).toContain(artist.email);
    expect(mailer.sent.some((m) => m.text.includes("2019"))).toBe(true);
  });
});

describe("arte da casa (produto sem artista)", () => {
  const admin: CurrentUser = {
    id: randomUUID(),
    email: "casa@exemplo.com",
    name: "Admin Casa",
    roles: ["ADMIN"],
    twoFactorEnabled: true,
  };

  async function houseUpload(body: Uint8Array) {
    const target = await requestHouseArtUpload(admin, {
      contentType: "image/png",
      size: body.length,
    });
    expect(target.key).toMatch(/^casa\//);
    expect((await browserPut(target.url, "image/png", body)).status).toBe(200);
    return target.key;
  }

  it("o ADMIN envia pelo mesmo editor; vira impressão, vitrine e entra nos lotes, fora da curadoria", async () => {
    await expect(
      requestHouseArtUpload(artist, { contentType: "image/png", size: 10 }),
    ).rejects.toThrow();
    const id = await createProduct(admin, {
      name: "Lua da Casa",
      description: "",
      categoryId: null,
      format: "QUADRADO",
      featured: false,
      variants: [
        {
          size: "8x8",
          material: "VINIL_BRILHO",
          priceCents: 900,
          active: true,
        },
      ],
    });
    const queuesBefore = await countReviewQueues(admin);

    // Recorte que não fecha a proporção: recusado como no envio do artista
    const bad = await houseUpload(await realPng(2000, 1500));
    await expect(
      attachHouseArt(admin, id, {
        fileKey: bad,
        framing: { x: 0, y: 0, width: 2000, height: 1500, rotation: 0 },
      }),
    ).rejects.toThrow("proporção");

    const key = await houseUpload(await realPng(2000, 1500));
    const framing = {
      x: 200,
      y: 0,
      width: 1500,
      height: 1500,
      rotation: 0 as const,
    };
    const artworkId = await attachHouseArt(admin, id, {
      fileKey: key,
      framing,
    });
    // Artista não confirma arquivo da casa
    await expect(inspectArtworkUpload(artist, key, "QUADRADO")).rejects.toThrow(
      "Arquivo não encontrado",
    );

    let product = await getProductForAdmin(admin, id);
    expect(product).toMatchObject({
      artworkId,
      artistId: null,
      imageUrl: `/imagens/artes/${artworkId}`,
    });
    expect(await getHouseArtFiles(admin, artworkId)).toMatchObject({
      derived: false,
    });
    // Sem o arquivo de impressão ainda, não publica (L7)
    await expect(publishProduct(admin, id)).rejects.toThrow(
      "ainda está sendo gerado",
    );
    expect(await countReviewQueues(admin)).toEqual(queuesBefore);
    expect(await getArtworkForReview(admin, artworkId)).toBeNull();

    expect(await drain()).toBe(0);
    const files = await getHouseArtFiles(admin, artworkId);
    expect(files).toMatchObject({ derived: true, kind: "PNG", cutUrl: null });
    expect(files?.showcaseUrl).toBeTruthy();
    expect(
      (await getArtworkPrintFiles([artworkId])).get(artworkId),
    ).toMatchObject({ kind: "PNG" });
    expect(mailer.sent.filter((m) => m.to === "casa@exemplo.com")).toEqual([]);

    // Troca de arquivo: um envio a mais na mesma arte, vitrine gerada no produto
    const again = await houseUpload(await realPng(1465, 1465));
    expect(
      await attachHouseArt(admin, id, {
        fileKey: again,
        framing: null,
      }),
    ).toBe(artworkId);
    product = await getProductForAdmin(admin, id);
    expect(product?.imageUrl).toBe(`/imagens/artes/${artworkId}`);
    expect(await drain()).toBe(0);
    expect((await getArtworkShowcase(artworkId))?.bytes.length).toBeGreaterThan(
      0,
    );

    // Publicar o produto da casa não move a arte nem avisa ninguém
    await publishProduct(admin, id);
    expect(await drain()).toBe(0);
    const [{ status }] = await db.query(
      `SELECT status FROM artworks WHERE id = $1`,
      [artworkId],
    );
    expect(status).toBe("APROVADA");

    // Mudar o formato tira a arte (e a imagem gerada dela)
    await updateProduct(admin, id, {
      name: "Lua da Casa",
      description: "",
      categoryId: null,
      format: "REDONDO",
      featured: false,
      variants: [
        {
          size: "8x8",
          material: "VINIL_BRILHO",
          priceCents: 900,
          active: true,
        },
      ],
    });
    product = await getProductForAdmin(admin, id);
    expect(product).toMatchObject({ artworkId: null, imageUrl: null });
  });

  it("o produto novo nasce com a arte; arte recusada não cria o produto", async () => {
    const input = {
      name: "Sol da Casa",
      description: "",
      categoryId: null,
      format: "QUADRADO" as const,
      featured: false,
      variants: [
        {
          size: "8x8" as const,
          material: "VINIL_BRILHO" as const,
          priceCents: 900,
          active: true,
        },
      ],
    };
    const count = async () =>
      (
        await db.query(
          `SELECT COUNT(*)::int AS count FROM products WHERE name = 'Sol da Casa'`,
        )
      )[0].count;

    const bad = await houseUpload(await realPng(2000, 1500));
    await expect(
      createProduct(admin, input, { fileKey: bad, framing: null }),
    ).rejects.toThrow("proporção");
    expect(await count()).toBe(0);

    const key = await houseUpload(await realPng(1465, 1465));
    const id = await createProduct(admin, input, {
      fileKey: key,
      framing: null,
    });
    const product = await getProductForAdmin(admin, id);
    expect(product?.artworkId).toBeTruthy();
    expect(product?.imageUrl).toBe(`/imagens/artes/${product?.artworkId}`);
    expect(await count()).toBe(1);

    expect(await drain()).toBe(0);
    await publishProduct(admin, id);
    expect((await getProductForAdmin(admin, id))?.status).toBe("PUBLICADO");
  });
});
