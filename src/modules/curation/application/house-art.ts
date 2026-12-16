import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { EventBus } from "@/shared/events";
import type { Framing } from "@/shared/framing";
import type { FileStorage } from "@/shared/storage";
import { isStickerFormat, type StickerFormat } from "@/shared/sticker-format";
import { CurationError } from "../domain/errors";
import { ARTE_DA_CASA_ENVIADA, type ArteDaCasaEnviadaV1 } from "../events";
import type { ArtworkRepository, Submission } from "./ports";
import type { ArtworkUpload } from "./uploads";

/** Versão registrada no envio da casa (não há licença de artista). */
export const HOUSE_LICENSE = "CASA";

export interface HouseArtInput {
  /** Arte da casa já ligada ao produto (troca de arquivo), ou null. */
  artworkId: string | null;
  title: string;
  format: string;
  fileKey: string;
  framing?: Framing | null;
}

/** Arquivos da arte da casa para a tela do produto. */
export interface HouseArtFiles {
  artworkId: string;
  format: StickerFormat;
  kind: Submission["kind"];
  submittedAt: Date;
  /** Derivados gerados pelo worker? */
  derived: boolean;
  showcaseUrl: string | null;
  printUrl: string | null;
  cutUrl: string | null;
}

/**
 * Arte da casa: o ADMIN sobe o arquivo do produto sem artista pelo mesmo
 * editor e a mesma conferência das artes de artista; ela nasce APROVADA
 * (sem curadoria) e ganha os mesmos derivados no worker.
 */
export function makeHouseArt(deps: {
  repository: ArtworkRepository;
  events: EventBus;
  storage: () => FileStorage;
  inspect: (
    actor: CurrentUser,
    key: string,
    format: StickerFormat,
    framing: Framing | null,
  ) => Promise<ArtworkUpload>;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const repo = deps.repository;
  const clock = deps.now ?? (() => new Date());

  const submission = (
    file: ArtworkUpload,
    number: number,
    at: Date,
  ): Submission => ({
    number,
    key: file.key,
    kind: file.kind,
    size: file.size,
    width: file.width,
    height: file.height,
    framing: file.framing,
    printKey: null,
    showcaseKey: null,
    cutKey: null,
    licenseVersion: HOUSE_LICENSE,
    authorshipDeclaredAt: at,
    submittedAt: at,
  });

  return {
    /**
     * Grava o envio; devolve a arte (nova, ou a mesma com um envio a mais) e
     * se ela terá imagem de vitrine (o PDF não tem).
     */
    async submit(
      actor: CurrentUser,
      input: HouseArtInput,
    ): Promise<{ artworkId: string; hasShowcase: boolean }> {
      authorize(actor, ["ADMIN"]);
      if (!isStickerFormat(input.format)) {
        throw new CurationError("Formato do produto desconhecido.");
      }
      const format = input.format;
      const title = input.title.trim().slice(0, 80);
      const file = await deps.inspect(
        actor,
        input.fileKey,
        format,
        input.framing ?? null,
      );
      return deps.write(async (manager) => {
        // Mesmo arquivo de novo (duplo clique): vale o envio já gravado
        const repeated = await repo.findSubmissionByKey(manager, file.key);
        const hasShowcase = file.kind !== "PDF";
        if (repeated) return { artworkId: repeated.artworkId, hasShowcase };
        const at = clock();
        const current = input.artworkId
          ? await repo.find(manager, input.artworkId, { lock: true })
          : null;
        let artworkId: string;
        let number: number;
        // Troca de arquivo: um envio a mais na mesma arte (mesmo formato)
        if (current && !current.artistId && current.format === format) {
          number = current.submissions + 1;
          const updated = {
            ...current,
            title,
            submissions: number,
            submittedAt: at,
          };
          if (!(await repo.update(manager, updated))) {
            throw new CurationError(
              "A arte mudou enquanto você enviava. Tente de novo.",
            );
          }
          artworkId = current.id;
        } else {
          number = 1;
          artworkId = await repo.insert(manager, {
            artistId: null,
            title,
            description: "",
            format,
            status: "APROVADA",
            submissions: 1,
            submittedAt: at,
            approval: null,
          });
          await repo.appendHistory(manager, artworkId, [
            {
              from: null,
              to: "APROVADA",
              actorId: actor.id,
              comment: "Arte da casa enviada pela equipe.",
              reason: null,
              at,
            },
          ]);
        }
        await repo.addSubmission(
          manager,
          artworkId,
          submission(file, number, at),
        );
        const payload: ArteDaCasaEnviadaV1 = { artworkId, submission: number };
        await deps.events.publish(manager, [
          {
            type: ARTE_DA_CASA_ENVIADA,
            version: 1,
            aggregateId: artworkId,
            payload,
          },
        ]);
        return { artworkId, hasShowcase };
      });
    },

    /** Prévia e downloads da arte da casa (URLs assinadas de 5 minutos). */
    async files(
      actor: CurrentUser,
      artworkId: string,
    ): Promise<HouseArtFiles | null> {
      authorize(actor, ["ADMIN"]);
      if (!/^[0-9a-f-]{36}$/i.test(artworkId)) return null;
      const manager = await deps.read();
      const artwork = await repo.find(manager, artworkId);
      if (!artwork || artwork.artistId) return null;
      const found = await repo.findSubmission(
        manager,
        artworkId,
        artwork.submissions,
      );
      if (!found) return null;
      const { submission: latest } = found;
      const storage = deps.storage();
      const url = (key: string | null, filename?: string) =>
        key
          ? storage.downloadUrl(key, { expiresInSeconds: 300, filename })
          : Promise.resolve(null);
      const name = artwork.title.replace(/[^\p{L}\p{N} -]/gu, "").trim();
      return {
        artworkId,
        format: artwork.format,
        kind: latest.kind,
        submittedAt: latest.submittedAt,
        derived: !!latest.printKey,
        showcaseUrl: await url(latest.showcaseKey),
        printUrl: await url(
          latest.printKey,
          `${name}-impressao.${latest.printKey?.endsWith(".pdf") ? "pdf" : "png"}`,
        ),
        cutUrl: await url(latest.cutKey, `${name}-corte.svg`),
      };
    },
  };
}
