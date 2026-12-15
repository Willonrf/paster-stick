import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { EventBus, NewEvent } from "@/shared/events";
import type { FileStorage } from "@/shared/storage";
import type { Framing } from "@/shared/framing";
import type { StickerFormat } from "@/shared/sticker-format";
import {
  assertSubmissionTerms,
  parseArtworkDetails,
  transition,
  type Artwork,
  type StatusChange,
} from "../domain/artwork";
import { CurationError } from "../domain/errors";
import {
  ARTE_ENVIADA,
  ARTE_STATUS_ALTERADO,
  type ArteEnviadaV1,
  type ArteStatusAlteradoV1,
} from "../events";
import type { ArtworkRepository, Submission } from "./ports";
import type { ArtworkUpload } from "./uploads";

export interface SubmitArtworkInput {
  title: string;
  description: string;
  format: string;
  /** Chave devolvida pelo pedido de upload, depois do PUT do navegador. */
  fileKey: string;
  /** Recorte do editor (PNG e SVG); sem ele, vale o arquivo inteiro. */
  framing?: Framing | null;
  authorshipDeclared: boolean;
  /** Versão da licença que a pessoa leu e aceitou. */
  licenseVersion: string;
}

export interface ResubmitArtworkInput {
  artworkId: string;
  /** Versão da arte vista na tela (concorrência otimista). */
  version: number;
  fileKey: string;
  framing?: Framing | null;
  authorshipDeclared: boolean;
  licenseVersion: string;
}

export interface MyArtwork extends Artwork {
  history: StatusChange[];
  submissions: number;
  files: Submission[];
  /** URL temporária do arquivo atual (prévia ou download), 5 minutos. */
  fileUrl: string;
}

interface Deps {
  repository: ArtworkRepository;
  events: EventBus;
  storage: () => FileStorage;
  inspect: (
    actor: CurrentUser,
    key: string,
    format: StickerFormat,
    framing: Framing | null,
  ) => Promise<ArtworkUpload>;
  /** Nome artístico (creator); cai no nome da conta. */
  artistName: (actor: CurrentUser) => Promise<string>;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}

const isUniqueViolation = (error: unknown) =>
  (error as { code?: string })?.code === "23505";

export function makeArtworks(deps: Deps) {
  const clock = deps.now ?? (() => new Date());
  const repo = deps.repository;

  function events(
    artwork: Artwork,
    actor: CurrentUser,
    artistName: string,
    change: StatusChange,
  ): NewEvent[] {
    const sent: ArteEnviadaV1 = {
      artworkId: artwork.id,
      artistId: artwork.artistId,
      artistName,
      title: artwork.title,
      format: artwork.format,
      submission: artwork.submissions,
    };
    const changed: ArteStatusAlteradoV1 = {
      artworkId: artwork.id,
      artistId: artwork.artistId,
      email: actor.email,
      name: actor.name,
      title: artwork.title,
      from: change.from,
      to: change.to,
      comment: change.comment,
    };
    return [
      {
        type: ARTE_ENVIADA,
        version: 1,
        aggregateId: artwork.id,
        payload: sent,
      },
      {
        type: ARTE_STATUS_ALTERADO,
        version: 1,
        aggregateId: artwork.id,
        payload: changed,
      },
    ];
  }

  const submission = (
    file: ArtworkUpload,
    number: number,
    licenseVersion: string,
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
    licenseVersion,
    authorshipDeclaredAt: at,
    submittedAt: at,
  });

  /** Mesmo arquivo enviado de novo (duplo clique): devolve a arte já criada. */
  async function alreadySubmitted(
    manager: EntityManager,
    actor: CurrentUser,
    key: string,
  ) {
    const found = await repo.findSubmissionByKey(manager, key);
    if (found && found.artistId !== actor.id) {
      throw new CurationError("Arquivo não encontrado.");
    }
    return found?.artworkId ?? null;
  }

  async function ownArtwork(
    manager: EntityManager,
    actor: CurrentUser,
    id: string,
    lock = false,
  ) {
    const artwork = /^[0-9a-f-]{36}$/i.test(id)
      ? await repo.find(manager, id, { lock })
      : null;
    // Arte de outra pessoa é tratada como inexistente (IDOR)
    if (!artwork || artwork.artistId !== actor.id) {
      throw new CurationError("Arte não encontrada.");
    }
    return artwork;
  }

  return {
    /** Primeiro envio: cria a arte e a manda para a curadoria (ENVIADA). */
    async submit(actor: CurrentUser, input: SubmitArtworkInput) {
      authorize(actor, "creatorzone");
      const details = parseArtworkDetails(input);
      assertSubmissionTerms(input);
      // Confere o arquivo (e o cadastro do artista) antes da transação
      const file = await deps.inspect(
        actor,
        input.fileKey,
        details.format,
        input.framing ?? null,
      );
      const artistName = await deps.artistName(actor);
      const run = () =>
        deps.write(async (manager) => {
          const existing = await alreadySubmitted(manager, actor, file.key);
          if (existing) return existing;
          const at = clock();
          const draft: Artwork = {
            id: "",
            artistId: actor.id,
            ...details,
            status: "RASCUNHO",
            submissions: 1,
            submittedAt: at,
            approval: null,
            createdAt: at,
            updatedAt: at,
            version: 1,
          };
          const { artwork: sent, change } = transition(draft, "ENVIADA", {
            actor: "ARTISTA",
            actorId: actor.id,
            at,
          });
          const id = await repo.insert(manager, {
            artistId: sent.artistId,
            title: sent.title,
            description: sent.description,
            format: sent.format,
            status: sent.status,
            submissions: sent.submissions,
            submittedAt: sent.submittedAt,
            approval: null,
          });
          await repo.addSubmission(
            manager,
            id,
            submission(file, 1, input.licenseVersion, at),
          );
          await repo.appendHistory(manager, id, [change]);
          await deps.events.publish(
            manager,
            events({ ...sent, id }, actor, artistName, change),
          );
          return id;
        });
      try {
        return await run();
      } catch (error) {
        // Envio concorrente do mesmo arquivo venceu: vale a arte dele
        if (!isUniqueViolation(error)) throw error;
        const existing = await alreadySubmitted(
          await deps.read(),
          actor,
          file.key,
        );
        if (!existing) throw error;
        return existing;
      }
    },

    /** Reenvio depois de ajustes: novo arquivo, termos aceitos de novo. */
    async resubmit(actor: CurrentUser, input: ResubmitArtworkInput) {
      authorize(actor, "creatorzone");
      assertSubmissionTerms(input);
      const current = await ownArtwork(
        await deps.read(),
        actor,
        input.artworkId,
      );
      if (current.status !== "AJUSTES_SOLICITADOS") {
        throw new CurationError(
          "Só dá para reenviar quando a curadoria pede ajustes.",
        );
      }
      const file = await deps.inspect(
        actor,
        input.fileKey,
        current.format,
        input.framing ?? null,
      );
      const artistName = await deps.artistName(actor);
      await deps.write(async (manager) => {
        if (await alreadySubmitted(manager, actor, file.key)) return;
        const artwork = await ownArtwork(manager, actor, input.artworkId, true);
        if (artwork.version !== input.version) {
          throw new CurationError(
            "A arte mudou enquanto você reenviava. Confira e tente de novo.",
          );
        }
        const at = clock();
        const { artwork: next, change } = transition(artwork, "EM_REVISAO", {
          actor: "ARTISTA",
          actorId: actor.id,
          at,
        });
        const updated = {
          ...next,
          submissions: artwork.submissions + 1,
          submittedAt: at,
        };
        if (!(await repo.update(manager, updated))) {
          throw new CurationError(
            "A arte mudou enquanto você reenviava. Confira e tente de novo.",
          );
        }
        await repo.addSubmission(
          manager,
          artwork.id,
          submission(file, updated.submissions, input.licenseVersion, at),
        );
        await repo.appendHistory(manager, artwork.id, [change]);
        await deps.events.publish(
          manager,
          events(updated, actor, artistName, change),
        );
      });
    },

    /** "Minhas artes": só as do artista logado. */
    async listMine(actor: CurrentUser) {
      authorize(actor, "creatorzone");
      return repo.listByArtist(await deps.read(), actor.id);
    },

    /** Detalhe de uma arte própria, com o histórico e os comentários. */
    async getMine(actor: CurrentUser, id: string): Promise<MyArtwork> {
      authorize(actor, "creatorzone");
      const manager = await deps.read();
      const artwork = await ownArtwork(manager, actor, id);
      const [history, files] = await Promise.all([
        repo.history(manager, id),
        repo.submissions(manager, id),
      ]);
      const latest = files.at(-1)!;
      const fileUrl = await deps.storage().downloadUrl(latest.key, {
        expiresInSeconds: 300,
        // PDF não tem prévia na tela: vira download com nome legível
        ...(latest.kind === "PDF" && { filename: `${artwork.title}.pdf` }),
      });
      return { ...artwork, history, files, fileUrl };
    },
  };
}
