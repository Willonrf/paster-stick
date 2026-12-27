import type { EntityManager } from "typeorm";
import type { EventHandler } from "@/shared/events";
import type { FileStorage } from "@/shared/storage";
import { derivativeKeys, showcasePath } from "../domain/derivatives";
import {
  ARTE_DA_CASA_ENVIADA,
  ARTE_ENVIADA,
  type ArteDaCasaEnviadaV1,
  type ArteEnviadaV1,
} from "../events";
import type { ArtworkRenderer, ArtworkRepository } from "./ports";
import { loggerFor } from "@/shared/log";

const log = loggerFor("curation");

/** A vitrine só aparece fora da curadoria depois da aprovação. */
const SHOWN = new Set(["APROVADA", "PUBLICADA"]);
/** Arte que pode ir para a produção (já virou produto). */
const PRINTABLE = new Set(["APROVADA", "PUBLICADA", "DESPUBLICADA"]);

/** Arquivo de impressão da arte para montar o lote. */
export interface PrintFile {
  /** PNG em 300 dpi (com a sangria) ou o PDF enviado pelo artista. */
  kind: "PNG" | "PDF";
  key: string;
  /** Arquivo de corte (contorno, SVG em mm na origem do PNG), ou null. */
  cutKey: string | null;
}

/**
 * Arquivos derivados de cada envio, gerados no worker a partir do original
 * e do enquadramento (nunca de um arquivo montado no navegador).
 */
export function makeArtworkDerivatives(deps: {
  repository: ArtworkRepository;
  storage: () => FileStorage;
  renderer: ArtworkRenderer;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const clock = deps.now ?? (() => new Date());
  const repo = deps.repository;

  /** Gera e grava os derivados do envio; já gerados, não faz nada. */
  async function derive(
    manager: EntityManager,
    artworkId: string,
    number: number,
  ) {
    const [artwork, found] = await Promise.all([
      repo.find(manager, artworkId),
      repo.findSubmission(manager, artworkId, number),
    ]);
    if (!artwork || !found) {
      throw new Error(`Envio ${number} da arte ${artworkId} não encontrado`);
    }
    const { id, submission } = found;
    if (submission.printKey) return; // reentrega
    if (submission.kind === "PDF") {
      // PDF não é rasterizado: imprime o próprio arquivo, sem vitrine
      await repo.setDerivatives(manager, id, {
        printKey: submission.key,
        showcaseKey: null,
        cutKey: null,
        at: clock(),
      });
      return;
    }
    const started = performance.now();
    const storage = deps.storage();
    const files = await deps.renderer.render({
      bytes: await storage.read(submission.key),
      kind: submission.kind,
      framing: submission.framing,
      format: artwork.format,
    });
    const keys = derivativeKeys(id);
    await storage.write(keys.print, files.print, "image/png");
    await storage.write(keys.showcase, files.showcase, "image/webp");
    if (files.cut) await storage.write(keys.cut, files.cut, "image/svg+xml");
    await repo.setDerivatives(manager, id, {
      printKey: keys.print,
      showcaseKey: keys.showcase,
      cutKey: files.cut ? keys.cut : null,
      at: clock(),
    });
    log.info(
      { submissionId: id, ms: Math.round(performance.now() - started) },
      "derivados gerados",
    );
  }

  return {
    handlers(): EventHandler<ArteEnviadaV1 | ArteDaCasaEnviadaV1>[] {
      const handler = (
        name: string,
        eventType: string,
      ): EventHandler<ArteEnviadaV1 | ArteDaCasaEnviadaV1> => ({
        name,
        eventType,
        async handle(event, manager) {
          if (event.version !== 1) {
            throw new Error(`${event.type} v${event.version} não suportado`);
          }
          await derive(
            manager,
            event.payload.artworkId,
            event.payload.submission,
          );
        },
      });
      return [
        handler("curation.gera_derivados", ARTE_ENVIADA),
        // Arte da casa (produto sem artista): os mesmos derivados
        handler("curation.gera_derivados_casa", ARTE_DA_CASA_ENVIADA),
      ];
    },

    /** Artes enviadas antes do editor: gera o que falta, uma por vez. */
    async backfill(log: (message: string) => void = () => {}) {
      const pending = await repo.pendingDerivatives(await deps.read());
      let done = 0;
      for (const { artworkId, number } of pending) {
        try {
          await deps.write((manager) => derive(manager, artworkId, number));
          done++;
        } catch (error) {
          log(`Arte ${artworkId}: ${(error as Error).message}`);
        }
      }
      return { pending: pending.length, done };
    },

    /** Imagem de vitrine da arte aprovada (último envio), para a loja. */
    async showcase(artworkId: string) {
      if (!/^[0-9a-f-]{36}$/i.test(artworkId)) return null;
      const manager = await deps.read();
      const artwork = await repo.find(manager, artworkId);
      if (!artwork || !SHOWN.has(artwork.status)) return null;
      const key = (
        await repo.findSubmission(manager, artworkId, artwork.submissions)
      )?.submission.showcaseKey;
      if (!key) return null;
      return {
        bytes: await deps.storage().read(key),
        updatedAt: artwork.updatedAt,
      };
    },

    /** Arquivos de impressão das artes (produção); sem arquivo, fica de fora. */
    async printFiles(artworkIds: readonly string[]) {
      const manager = await deps.read();
      const out = new Map<string, PrintFile>();
      for (const artworkId of new Set(artworkIds)) {
        const artwork = await repo.find(manager, artworkId);
        if (!artwork || !PRINTABLE.has(artwork.status)) continue;
        const found = await repo.findSubmission(
          manager,
          artworkId,
          artwork.submissions,
        );
        const key = found?.submission.printKey;
        if (!key) continue;
        out.set(artworkId, {
          kind: key.toLowerCase().endsWith(".pdf") ? "PDF" : "PNG",
          key,
          cutKey: found.submission.cutKey,
        });
      }
      return out;
    },

    /** Endereço da vitrine na loja, se a arte já tem a imagem gerada. */
    async showcaseUrl(artworkId: string) {
      const manager = await deps.read();
      const artwork = await repo.find(manager, artworkId);
      if (!artwork) return null;
      const found = await repo.findSubmission(
        manager,
        artworkId,
        artwork.submissions,
      );
      return found?.submission.showcaseKey ? showcasePath(artworkId) : null;
    },
  };
}
