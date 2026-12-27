import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import { PRINT_DPI } from "@/shared/sticker-format";
import {
  BATCH_STATUS_LABELS,
  JOB_STAGE_FOR,
  assertSheetMargins,
  asStickerFormat,
  nextBatchStatus,
  parseCutSvg,
  parsePieceId,
  pieceId,
  pieceOutline,
  pieceSize,
  sheetOutlines,
  sheetArea,
  sheetCutSvg,
  sheetHeader,
  type BatchSheet,
  type ContourShape,
  type CutShape,
  type PrintBatch,
  type PrintBlocker,
  type SheetMargins,
} from "../domain/batch";
import type { BoardFilters } from "../domain/board";
import {
  fillLastSheet,
  layoutSheets,
  sheetUsage,
  type Piece,
  type Sheet,
} from "../domain/nesting";
import { ProductionError, type PrintJob } from "../domain/print-job";
import { sheetPdfContent } from "../domain/sheet-pdf";
import { LOTE_MONTADO, type LoteMontadoV1 } from "../events";
import type { BatchDeps, PrintSource } from "./ports";
import { loggerFor } from "@/shared/log";

const log = loggerFor("production");

const STAFF = ["ADMIN", "OPERADOR_PRODUCAO"] as const;
const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);
/** Itens por lote (peças = soma das quantidades). */
const MAX_JOBS = 100;
const MAX_PIECES = 500;

export interface PendingItem {
  job: PrintJob;
  blocker: PrintBlocker | null;
  /** Medida da peça na folha (com a sangria), em mm. */
  piece: { width: number; height: number } | null;
}

export interface BatchPlan {
  material: string;
  /** Margens da folha usadas na distribuição. */
  margins: SheetMargins;
  jobs: PrintJob[];
  sheets: BatchSheet[];
  /** Aproveitamento de cada folha (0 a 1). */
  usage: number[];
  /** Itens pendentes do mesmo material que caberiam na última folha. */
  suggestions: PrintJob[];
  /** Linha de corte de cada peça de contorno (prévia), por folha. */
  outlines: (string | null)[][];
}

export function makeBatches(deps: BatchDeps) {
  const { repository, read, write } = deps;
  const clock = deps.now ?? (() => new Date());

  /** Arquivo de impressão, medida e corte de cada item. */
  async function inspect(jobs: PrintJob[]) {
    const sources = await deps.sources([...new Set(jobs.map((j) => j.sku))]);
    const contours = new Map<string, ContourShape | null>();
    const out = new Map<
      string,
      PendingItem & { source: PrintSource | null; contour: ContourShape | null }
    >();
    for (const job of jobs) {
      const source = sources.get(job.sku) ?? null;
      let contour: ContourShape | null = null;
      let blocker: PrintBlocker | null = null;
      if (!source) blocker = "SEM_ARQUIVO";
      else if (source.kind === "PDF") blocker = "ARQUIVO_PDF";
      else if (job.format === "CONTORNO") {
        if (!source.cutKey) blocker = "SEM_CORTE";
        else {
          if (!contours.has(source.cutKey)) {
            const svg = new TextDecoder().decode(
              await deps.readFile(source.cutKey),
            );
            contours.set(source.cutKey, parseCutSvg(svg));
          }
          contour = contours.get(source.cutKey) ?? null;
          if (!contour) blocker = "SEM_CORTE";
        }
      }
      const piece = blocker ? null : pieceSize(job, contour);
      if (!blocker && !piece) blocker = "FORMATO";
      out.set(job.id, { job, blocker, piece, source, contour });
    }
    return out;
  }

  /** Peças do item, uma por unidade (o contorno com a forma do corte). */
  function piecesOf(item: {
    job: PrintJob;
    piece: { width: number; height: number } | null;
    contour: ContourShape | null;
  }): Piece[] {
    const shape = pieceOutline(item.job, item.contour);
    return Array.from({ length: item.job.quantity }, (_, i) => ({
      id: pieceId(item.job.id, i + 1),
      ...item.piece!,
      ...shape,
    }));
  }

  const shapeOf = (item: { job: PrintJob; contour: ContourShape | null }) => ({
    format: asStickerFormat(item.job.format),
    contour: item.contour,
  });

  /** Peças (uma por unidade) e folhas na posição da A4. */
  function layout(
    items: Parameters<typeof piecesOf>[0][],
    margins: SheetMargins,
  ) {
    const pieces = items.flatMap(piecesOf);
    const area = sheetArea(margins);
    const sheets = layoutSheets(pieces, area);
    return {
      area,
      relative: sheets,
      sheets: sheets.map((s) => toBatchSheet(s, margins)),
    };
  }

  const toBatchSheet = (sheet: Sheet, margins: SheetMargins): BatchSheet => ({
    placements: sheet.placements.map((p) => ({
      ...parsePieceId(p.id),
      x: p.x + margins.left,
      y: p.y + margins.top,
      width: p.width,
      height: p.height,
      rotated: p.rotated,
      ...(p.flipped ? { flipped: true } : {}),
    })),
  });

  /** Confere a seleção e distribui nas folhas. */
  async function plan(
    manager: EntityManager,
    jobs: PrintJob[],
    ids: readonly string[],
  ): Promise<BatchPlan> {
    if (ids.length === 0) {
      throw new ProductionError("Marque ao menos um item para o lote.");
    }
    if (ids.length > MAX_JOBS) {
      throw new ProductionError(`No máximo ${MAX_JOBS} itens por lote.`);
    }
    if (jobs.length !== new Set(ids).size) {
      throw new ProductionError("Item não encontrado. Recarregue a lista.");
    }
    for (const job of jobs) {
      if (job.canceledAt || job.batchId || job.stage !== "NA_FILA") {
        throw new ProductionError(
          `O item do pedido #${job.orderNumber} já não está na fila. Recarregue a lista.`,
        );
      }
    }
    const materials = new Set(jobs.map((j) => j.material));
    if (materials.size > 1) {
      throw new ProductionError(
        "Um lote é de um material só (uma mídia por folha). Separe os itens.",
      );
    }
    if (jobs.reduce((s, j) => s + j.quantity, 0) > MAX_PIECES) {
      throw new ProductionError(`No máximo ${MAX_PIECES} adesivos por lote.`);
    }
    const info = await inspect(jobs);
    const blocked = [...info.values()].find((i) => i.blocker);
    if (blocked) {
      throw new ProductionError(
        `O item do pedido #${blocked.job.orderNumber} não pode entrar no lote.`,
      );
    }
    const margins = await deps.settings.sheet(manager);
    const { area, relative, sheets } = layout(
      jobs.map((j) => info.get(j.id)!),
      margins,
    );

    // Sugestões: pendentes do mesmo material que cabem inteiros na última
    const [material] = materials;
    const others = (
      await repository.pending(manager, { material, size: null })
    ).filter((j) => !ids.includes(j.id));
    const otherInfo = await inspect(others.slice(0, 50));
    const last = relative[relative.length - 1];
    const suggestions = [...otherInfo.values()]
      .filter((i) => i.piece)
      .filter((i) => {
        const units = piecesOf(i);
        return fillLastSheet(last, units, area).length === units.length;
      })
      .map((i) => i.job);

    return {
      material,
      margins,
      jobs,
      sheets,
      usage: relative.map((s) => sheetUsage(s, area)),
      suggestions,
      outlines: sheets.map((s) =>
        sheetOutlines(s, (jobId) => shapeOf(info.get(jobId)!)),
      ),
    };
  }

  async function loadBatch(manager: EntityManager, id: string) {
    const batch = isUuid(id) ? await repository.find(manager, id) : null;
    if (!batch) throw new ProductionError("Lote não encontrado.");
    return batch;
  }

  return {
    /** Margens da folha de impressão (prévia e montagem dos próximos lotes). */
    async sheetMargins(actor: CurrentUser) {
      authorize(actor, STAFF);
      return deps.settings.sheet(await read());
    },

    /** Só ADMIN: muda as margens da folha, com auditoria. Lotes montados não mudam. */
    async updateSheetMargins(actor: CurrentUser, next: SheetMargins) {
      authorize(actor, ["ADMIN"]);
      assertSheetMargins(next);
      const margins: SheetMargins = {
        left: next.left,
        top: next.top,
        right: next.right,
        bottom: next.bottom,
        gap: next.gap,
      };
      await write(async (manager) => {
        const before = await deps.settings.sheet(manager);
        await deps.settings.saveSheet(manager, margins);
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "production.folha_alterada",
          entityType: "production_settings",
          entityId: "1",
          before: { ...before },
          after: { ...margins },
        });
      });
      return margins;
    },

    /** Checklist: itens na fila, fora de lote, com o que impede cada um. */
    async pending(actor: CurrentUser, filters: BoardFilters) {
      authorize(actor, STAFF);
      const manager = await read();
      const info = await inspect(await repository.pending(manager, filters));
      return [...info.values()].map(({ job, blocker, piece }): PendingItem => ({
        job,
        blocker,
        piece,
      }));
    },

    /** Prévia das folhas antes de confirmar (nada é gravado). */
    async preview(actor: CurrentUser, jobIds: readonly string[]) {
      authorize(actor, STAFF);
      const ids = jobIds.filter(isUuid);
      const manager = await read();
      const all = await repository.pending(manager, {
        material: null,
        size: null,
      });
      const jobs = all.filter((j) => ids.includes(j.id));
      return plan(manager, jobs, ids);
    },

    /** Grava o lote, põe os itens nele e pede os arquivos ao worker. */
    async assemble(actor: CurrentUser, jobIds: readonly string[]) {
      authorize(actor, STAFF);
      const ids = [...new Set(jobIds.filter(isUuid))];
      return write(async (manager) => {
        const jobs = await repository.lockJobs(manager, ids);
        const planned = await plan(manager, jobs, ids);
        const batch = await repository.insert(manager, {
          material: planned.material,
          sheets: planned.sheets,
          margins: planned.margins,
          createdBy: actor.id,
        });
        await repository.assign(manager, ids, batch.id);
        const payload: LoteMontadoV1 = {
          batchId: batch.id,
          number: batch.number,
        };
        await deps.events.publish(manager, [
          {
            type: LOTE_MONTADO,
            version: 1,
            aggregateId: batch.id,
            payload,
          },
        ]);
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "production.lote_montado",
          entityType: "print_batch",
          entityId: batch.id,
          after: {
            number: batch.number,
            material: planned.material,
            sheets: planned.sheets.length,
            jobs: ids,
          },
        });
        return batch;
      });
    },

    async list(actor: CurrentUser) {
      authorize(actor, STAFF);
      return repository.list(await read(), 30);
    },

    /** Lote com os itens e o mapa da folha. */
    async get(actor: CurrentUser, id: string) {
      authorize(actor, STAFF);
      const manager = await read();
      const batch = await loadBatch(manager, id);
      const jobs = await repository.jobsOf(manager, batch.id);
      const info = await inspect(jobs);
      const outlines = batch.sheets.map((s) =>
        sheetOutlines(s, (jobId) => {
          const item = info.get(jobId);
          return item ? shapeOf(item) : null;
        }),
      );
      return { batch, jobs, outlines };
    },

    /** Número do lote de cada item (quadro de produção). */
    async numbers(actor: CurrentUser, ids: readonly string[]) {
      authorize(actor, STAFF);
      return repository.numbers(await read(), ids);
    },

    /** Leva o lote ao próximo status e os itens dele à etapa correspondente. */
    async advance(actor: CurrentUser, input: { id: string; version: number }) {
      authorize(actor, STAFF);
      return write(async (manager) => {
        const batch = await loadBatch(manager, input.id);
        if (batch.version !== input.version) {
          throw new ProductionError(
            "Este lote foi movido por outra pessoa. Recarregue a página.",
          );
        }
        const next = nextBatchStatus(batch.status);
        if (!next) throw new ProductionError("O lote já foi conferido.");
        const jobs = (await repository.jobsOf(manager, batch.id)).filter(
          (j) => !j.canceledAt,
        );
        for (const job of jobs) {
          await deps.advanceJob(manager, actor, job.id, JOB_STAGE_FOR[next]);
        }
        if (!(await repository.updateStatus(manager, batch, next))) {
          throw new ProductionError(
            "Este lote foi movido por outra pessoa. Recarregue a página.",
          );
        }
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "production.lote_avancado",
          entityType: "print_batch",
          entityId: batch.id,
          before: { status: batch.status },
          after: { status: next, jobs: jobs.map((j) => j.id) },
        });
        return { status: next, label: BATCH_STATUS_LABELS[next] };
      });
    },

    /** Bytes de um arquivo do lote ("impressao.pdf" ou "corte-<k>.svg"). */
    async file(actor: CurrentUser, id: string, name: string) {
      authorize(actor, STAFF);
      const batch = await loadBatch(await read(), id);
      const cut = /^corte-(\d{1,3})\.svg$/.exec(name);
      const key =
        name === "impressao.pdf"
          ? batch.pdfKey
          : cut
            ? batch.cutKeys[Number(cut[1]) - 1]
            : null;
      if (!key) return null;
      return {
        bytes: await deps.readFile(key),
        contentType: cut ? "image/svg+xml" : "application/pdf",
        filename: `lote-${batch.number}-${name}`,
      };
    },

    /** Worker: gera o PDF de impressão e o corte de cada folha. */
    handlers() {
      return [
        {
          name: "production.gera_arquivos_lote",
          eventType: LOTE_MONTADO,
          async handle(
            event: { version: number; type: string; payload: LoteMontadoV1 },
            manager: EntityManager,
          ) {
            if (event.version !== 1) {
              throw new Error(`${event.type} v${event.version} não suportado`);
            }
            const batch = await repository.find(manager, event.payload.batchId);
            if (!batch) throw new Error("Lote não encontrado");
            if (batch.filesAt) return; // reentrega
            const started = performance.now();
            await renderFiles(manager, batch);
            log.info(
              {
                batchId: batch.id,
                sheets: batch.sheets.length,
                ms: Math.round(performance.now() - started),
              },
              "arquivos do lote gerados",
            );
          },
        },
      ];
    },
  };

  async function renderFiles(manager: EntityManager, batch: PrintBatch) {
    const jobs = await repository.jobsOf(manager, batch.id);
    const info = await inspect(jobs);
    const names = new Map<string, string>();
    const images = new Map<string, { png: Uint8Array; maxPx: number }>();
    const shapes = new Map<string, CutShape>();
    const byKey = new Map<string, string>();
    for (const [jobId, item] of info) {
      if (!item.source || item.source.kind !== "PNG") {
        throw new Error(`Item ${jobId} do lote sem arquivo de impressão`);
      }
      // Mesmo arquivo em vários itens: uma imagem só no PDF
      let name = byKey.get(item.source.key);
      const longMm = Math.max(item.piece!.width, item.piece!.height);
      const maxPx = Math.ceil((longMm / 25.4) * PRINT_DPI);
      if (!name) {
        name = `Im${byKey.size}`;
        byKey.set(item.source.key, name);
        images.set(name, {
          png: await deps.readFile(item.source.key),
          maxPx,
        });
      } else {
        const image = images.get(name)!;
        image.maxPx = Math.max(image.maxPx, maxPx);
      }
      names.set(jobId, name);
      shapes.set(jobId, shapeOf(item));
    }
    const total = batch.sheets.length;
    const label = deps.materialLabel(batch.material);
    const pages = batch.sheets.map((sheet, i) => ({
      content: sheetPdfContent(
        sheet,
        (jobId) => names.get(jobId) ?? null,
        sheetHeader(batch.number, label, i + 1, total),
      ),
    }));
    const pdf = await (await deps.renderer()).render({ pages, images });
    const storage = deps.storage();
    const pdfKey = `lotes/${batch.id}/impressao.pdf`;
    await storage.write(pdfKey, pdf, "application/pdf");
    const cutKeys: string[] = [];
    for (const [i, sheet] of batch.sheets.entries()) {
      const key = `lotes/${batch.id}/corte-${i + 1}.svg`;
      const svg = sheetCutSvg(sheet, (jobId) => shapes.get(jobId)!);
      await storage.write(key, new TextEncoder().encode(svg), "image/svg+xml");
      cutKeys.push(key);
    }
    await repository.setFiles(manager, batch.id, {
      pdfKey,
      cutKeys,
      at: clock(),
    });
  }
}
