import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { inflateSync } from "node:zlib";
import type { DataSource } from "typeorm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CurrentUser } from "@/modules/identity";
import { dispatchBatch } from "@/shared/events";
import { storageFromEnv } from "@/shared/storage";
import {
  databaseUrlOf,
  openTestDatabase,
} from "../../../tests/support/database";
import { realPng } from "../../../tests/support/files";
import {
  advancePrintBatch,
  advancePrintJob,
  assemblePrintBatch,
  failPrintJob,
  getPrintBatch,
  listPendingPrints,
  listPrintBatches,
  previewPrintBatch,
  productionHandlers,
  readPrintBatchFile,
  DEFAULT_SHEET_MARGINS,
  getSheetMargins,
  updateSheetMargins,
} from ".";

let db: DataSource;
let dir: string;
const env = { ...process.env };

const staff = (id: string, roles: CurrentUser["roles"]): CurrentUser => ({
  id,
  email: `${id}@exemplo.com`,
  name: id,
  roles,
  twoFactorEnabled: true,
});
const operator = staff("operador", ["OPERADOR_PRODUCAO"]);
const admin = staff("admin", ["ADMIN"]);
const customer = staff("cliente", ["CLIENTE"]);

const ART_SKU = "PS-LUA-8x8-VB";
const ROUND_SKU = "PS-SOL-5x5-VB";
const HOUSE_SKU = "PS-CASA-8x8-VB";
const HOLO_SKU = "PS-LUA-12x12-HO";

/** Arte publicada com arquivo de impressão no storage e o produto dela. */
async function seedArtworkProduct(
  slug: string,
  format: string,
  variants: [string, string, string][],
) {
  const [{ id: artworkId }] = await db.query(
    `INSERT INTO artworks (artist_id, title, format, status, submissions)
     VALUES ($1, $2, $3, 'PUBLICADA', 1) RETURNING id`,
    [randomUUID(), slug, format],
  );
  const printKey = `derivados/${randomUUID()}/impressao.png`;
  await storageFromEnv().write(printKey, await realPng(120, 120), "image/png");
  await db.query(
    `INSERT INTO artwork_submissions (artwork_id, number, file_key, file_kind, file_size, license_version, authorship_declared_at, submitted_at, print_key)
     VALUES ($1, 1, $2, 'PNG', 10, '1', now(), now(), $3)`,
    [artworkId, `artes/u/${randomUUID()}.png`, printKey],
  );
  await seedProduct(slug, format, variants, artworkId);
}

async function seedProduct(
  slug: string,
  format: string,
  variants: [string, string, string][],
  artworkId: string | null = null,
) {
  const [{ id }] = await db.query(
    `INSERT INTO products (slug, name, description, status, published_at, format, artwork_id)
     VALUES ($1, $1, '', 'PUBLICADO', now(), $2, $3) RETURNING id`,
    [slug, format, artworkId],
  );
  for (const [size, material, sku] of variants) {
    await db.query(
      `INSERT INTO product_variants (product_id, size, material, sku, price_cents)
       VALUES ($1, $2, $3, $4, 1000)`,
      [id, size, material, sku],
    );
  }
}

/** pedido.faturado (v2) direto no handler: cria os print_jobs. */
async function invoice(
  number: number,
  items: {
    sku: string;
    format: string;
    size: string;
    material: string;
    quantity: number;
  }[],
) {
  const handler = productionHandlers().find(
    (h) => h.name === "production.criar_impressoes",
  )!;
  await db.transaction((manager) =>
    handler.handle(
      {
        id: randomUUID(),
        type: "pedido.faturado",
        version: 2,
        occurredAt: new Date(),
        aggregateId: randomUUID(),
        payload: {
          orderId: randomUUID(),
          number,
          items: items.map((i) => ({ ...i, productName: i.sku })),
        },
      },
      manager,
    ),
  );
}

async function drain() {
  for (;;) {
    const result = await dispatchBatch({
      dataSource: db,
      handlers: productionHandlers(),
    });
    if (result.processed === 0 && result.failed === 0) return;
  }
}

beforeAll(async () => {
  db = await openTestDatabase();
  dir = await mkdtemp(join(tmpdir(), "lotes-"));
  process.env.DATABASE_URL = databaseUrlOf(db);
  process.env.LOCAL_STORAGE_DIR = dir;
  process.env.FILE_STORAGE = "local";

  await seedArtworkProduct("lua", "QUADRADO", [
    ["8x8", "VINIL_BRILHO", ART_SKU],
    ["12x12", "HOLOGRAFICO", HOLO_SKU],
  ]);
  await seedArtworkProduct("sol", "REDONDO", [
    ["5x5", "VINIL_BRILHO", ROUND_SKU],
  ]);
  await seedProduct("casa", "QUADRADO", [["8x8", "VINIL_BRILHO", HOUSE_SKU]]);
  await invoice(1001, [
    {
      sku: ART_SKU,
      format: "QUADRADO",
      size: "8x8",
      material: "VINIL_BRILHO",
      quantity: 5,
    },
    {
      sku: HOUSE_SKU,
      format: "QUADRADO",
      size: "8x8",
      material: "VINIL_BRILHO",
      quantity: 1,
    },
  ]);
  await invoice(1002, [
    {
      sku: ROUND_SKU,
      format: "REDONDO",
      size: "5x5",
      material: "VINIL_BRILHO",
      quantity: 1,
    },
    {
      sku: HOLO_SKU,
      format: "QUADRADO",
      size: "12x12",
      material: "HOLOGRAFICO",
      quantity: 1,
    },
  ]);
});

afterAll(async () => {
  process.env = env;
  await db.destroy();
  await rm(dir, { recursive: true, force: true });
});

describe("lotes de impressão", () => {
  it("checklist diz o que pode entrar; a prévia monta as folhas e sugere o que cabe", async () => {
    await expect(
      listPendingPrints(customer, { material: null, size: null }),
    ).rejects.toThrow();
    const pending = await listPendingPrints(operator, {
      material: null,
      size: null,
    });
    const bySku = new Map(pending.map((p) => [p.job.sku, p]));
    expect(bySku.get(ART_SKU)).toMatchObject({
      blocker: null,
      piece: { width: 84, height: 84 },
    });
    expect(bySku.get(HOUSE_SKU)?.blocker).toBe("SEM_ARQUIVO");

    const art = bySku.get(ART_SKU)!.job;
    const holo = bySku.get(HOLO_SKU)!.job;
    await expect(
      previewPrintBatch(operator, [art.id, bySku.get(HOUSE_SKU)!.job.id]),
    ).rejects.toThrow("não pode entrar no lote");
    await expect(
      previewPrintBatch(operator, [art.id, holo.id]),
    ).rejects.toThrow("um material só");

    // 5 de 8 cm (84 mm com a sangria): 2 por linha, 3 linhas na A4 útil;
    // sobra a vaga de uma, onde cabe um redondo de 5 cm
    const plan = await previewPrintBatch(operator, [art.id]);
    expect(plan.sheets).toHaveLength(1);
    expect(plan.sheets[0].placements).toHaveLength(5);
    expect(plan.usage[0]).toBeCloseTo((5 * 84 * 84) / (174 * 260), 5);
    expect(plan.suggestions.map((j) => j.sku)).toEqual([ROUND_SKU]);
    expect(plan.margins).toEqual(DEFAULT_SHEET_MARGINS);

    // Margens da folha: só ADMIN muda, com auditoria; a prévia usa as novas
    const wide = { left: 25, top: 19, right: 25, bottom: 18, gap: 4 };
    await expect(updateSheetMargins(operator, wide)).rejects.toThrow();
    await expect(
      updateSheetMargins(admin, { ...wide, left: 14 }),
    ).rejects.toThrow("Margem esquerda: de 15 a 40 mm");
    await updateSheetMargins(admin, wide);
    expect(await getSheetMargins(operator)).toEqual(wide);
    // 160 mm de largura: 1 adesivo de 84 mm por linha, 3 linhas
    const narrow = await previewPrintBatch(operator, [art.id]);
    expect(narrow.sheets.map((s) => s.placements.length)).toEqual([3, 2]);
    expect(
      Math.min(...narrow.sheets[0].placements.map((p) => p.x)),
    ).toBeGreaterThanOrEqual(25);
    expect(narrow.margins).toEqual(wide);
    const [audit] = await db.query(
      `SELECT before, after FROM audit_logs WHERE action = 'production.folha_alterada'`,
    );
    expect(audit).toEqual({ before: DEFAULT_SHEET_MARGINS, after: wide });
    await updateSheetMargins(admin, DEFAULT_SHEET_MARGINS);
  });

  it("monta, gera o PDF e o corte no worker, e move os itens junto com o lote", async () => {
    const pending = await listPendingPrints(operator, {
      material: "VINIL_BRILHO",
      size: null,
    });
    const ids = pending.filter((p) => !p.blocker).map((p) => p.job.id);
    expect(ids).toHaveLength(2);
    const { id, number } = await assemblePrintBatch(operator, ids);
    expect(number).toBeGreaterThan(0);
    await expect(assemblePrintBatch(operator, ids)).rejects.toThrow(
      "já não está na fila",
    );
    expect(
      (await listPendingPrints(operator, { material: null, size: null })).map(
        (p) => p.job.sku,
      ),
    ).toEqual([HOUSE_SKU, HOLO_SKU]);

    // Antes do worker, sem arquivos
    expect(await readPrintBatchFile(operator, id, "impressao.pdf")).toBeNull();
    await drain();
    const pdf = await readPrintBatchFile(operator, id, "impressao.pdf");
    const text = Buffer.from(pdf!.bytes).toString("latin1");
    expect(text.startsWith("%PDF-1.7")).toBe(true);
    expect(text.match(/\/Type \/Page /g)).toHaveLength(1);
    // Duas artes = duas imagens; 6 peças desenhadas
    expect(text.match(/\/Subtype \/Image/g)).toHaveLength(2);
    const content = [...text.matchAll(/stream\n([\s\S]*?)\nendstream/g)]
      .map((m) => {
        try {
          return inflateSync(Buffer.from(m[1], "latin1")).toString("latin1");
        } catch {
          return "";
        }
      })
      .find((s) => s.includes(" Do Q"))!;
    expect(content.match(/ Do Q/g)).toHaveLength(6);
    expect(content).toContain(
      `(Lote #${number} \\267 Vinil brilho \\267 folha 1/1)`,
    );
    const cut = await readPrintBatchFile(operator, id, "corte-1.svg");
    const svg = new TextDecoder().decode(cut!.bytes);
    expect(svg.match(/<rect x=/g)).toHaveLength(5 + 1); // + a marca cheia do canto
    expect(svg.match(/<circle /g)).toHaveLength(1);
    expect(await readPrintBatchFile(operator, id, "corte-2.svg")).toBeNull();
    expect(await readPrintBatchFile(operator, id, "../x")).toBeNull();

    const { batch, jobs } = await getPrintBatch(operator, id);
    expect(batch.margins).toEqual(DEFAULT_SHEET_MARGINS);
    expect(batch.status).toBe("MONTADO");
    expect((await listPrintBatches(operator))[0].id).toBe(id);

    // Item de lote não anda sozinho no quadro
    const art = jobs.find((j) => j.sku === ART_SKU)!;
    await expect(
      advancePrintJob(operator, {
        jobId: art.id,
        version: art.version,
        to: "IMPRIMINDO",
      }),
    ).rejects.toThrow("mova pelo lote");

    await advancePrintBatch(operator, { id, version: batch.version });
    await expect(
      advancePrintBatch(operator, { id, version: batch.version }),
    ).rejects.toThrow("outra pessoa");
    let current = await getPrintBatch(operator, id);
    expect(current.batch.status).toBe("IMPRESSO");
    expect(current.jobs.map((j) => j.stage)).toEqual([
      "IMPRIMINDO",
      "IMPRIMINDO",
    ]);

    // Falha numa peça: o item volta à fila, fora do lote
    const round = current.jobs.find((j) => j.sku === ROUND_SKU)!;
    await failPrintJob(operator, {
      jobId: round.id,
      version: round.version,
      reason: "Tinta borrada",
    });
    current = await getPrintBatch(operator, id);
    expect(current.jobs.map((j) => j.sku)).toEqual([ART_SKU]);
    expect(
      (await listPendingPrints(operator, { material: null, size: null })).map(
        (p) => p.job.sku,
      ),
    ).toContain(ROUND_SKU);

    for (const status of ["LAMINADO", "CORTADO", "CONFERIDO"]) {
      const { batch: b } = await getPrintBatch(operator, id);
      expect(
        (await advancePrintBatch(operator, { id, version: b.version })).status,
      ).toBe(status);
    }
    current = await getPrintBatch(operator, id);
    expect(current.jobs[0].stage).toBe("CONCLUIDO");
    await expect(
      advancePrintBatch(operator, { id, version: current.batch.version }),
    ).rejects.toThrow("já foi conferido");

    const events: { type: string; payload: { orderCompleted?: boolean } }[] =
      await db.query(
        `SELECT type, payload FROM outbox_events WHERE type LIKE 'impressao.%' ORDER BY occurred_at`,
      );
    expect(events.map((e) => e.type)).toEqual([
      "impressao.iniciada",
      "impressao.iniciada",
      "impressao.concluida",
    ]);
    // O item da casa do mesmo pedido continua na fila
    expect(events[2].payload.orderCompleted).toBe(false);

    const audit: { action: string }[] = await db.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY at`,
      [id],
    );
    expect(audit.map((a) => a.action)).toEqual([
      "production.lote_montado",
      "production.lote_avancado",
      "production.lote_avancado",
      "production.lote_avancado",
      "production.lote_avancado",
    ]);
  });

  it("contorno: peças encaixadas pela forma, com o corte de cada uma", async () => {
    // Estrela de 12 cm (arquivo de impressão com 2 mm de folga em volta)
    const points: string[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 27 : 60;
      const a = (Math.PI * i) / 5 - Math.PI / 2;
      points.push(`${62 + r * Math.cos(a)} ${62 + r * Math.sin(a)}`);
    }
    const cutKey = `derivados/${randomUUID()}/corte.svg`;
    await storageFromEnv().write(
      cutKey,
      new TextEncoder().encode(
        `<svg xmlns="http://www.w3.org/2000/svg" width="124mm" height="124mm" viewBox="0 0 124 124"><path d="M${points.join("L")}Z" fill="none" stroke="#000" stroke-width="0.25"/></svg>`,
      ),
      "image/svg+xml",
    );
    await seedArtworkProduct("estrela", "CONTORNO", [
      ["8x8", "VINIL_FOSCO", "PS-ESTRELA-8x8-VF"],
    ]);
    await db.query(
      `UPDATE artwork_submissions SET cut_key = $1
       WHERE artwork_id = (SELECT id FROM artworks WHERE title = 'estrela')`,
      [cutKey],
    );
    await invoice(1003, [
      {
        sku: "PS-ESTRELA-8x8-VF",
        format: "CONTORNO",
        size: "8x8",
        material: "VINIL_FOSCO",
        quantity: 14,
      },
    ]);
    const [item] = await listPendingPrints(operator, {
      material: "VINIL_FOSCO",
      size: null,
    });
    expect(item.blocker).toBeNull();
    // Pela caixa seriam 6 por folha (3 folhas); pela forma, 7
    const plan = await previewPrintBatch(operator, [item.job.id]);
    expect(plan.sheets.map((s) => s.placements.length)).toEqual([7, 7]);
    expect(plan.usage[0]).toBeLessThan(1);
    expect(plan.outlines[0].every((d) => d?.startsWith("M"))).toBe(true);

    const { id } = await assemblePrintBatch(operator, [item.job.id]);
    await drain();
    const svg = new TextDecoder().decode(
      (await readPrintBatchFile(operator, id, "corte-1.svg"))!.bytes,
    );
    const { batch, outlines } = await getPrintBatch(operator, id);
    expect(batch.sheets).toEqual(plan.sheets);
    expect(outlines).toEqual(plan.outlines);
    // Os cortes do arquivo são os mesmos desenhados na tela
    for (const d of outlines[0]) expect(svg).toContain(`<path d="${d}"/>`);
  });
});
