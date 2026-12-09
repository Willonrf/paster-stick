import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { EventBus, NewEvent } from "@/shared/events";
import type { FileStorage } from "@/shared/storage";
import {
  transition,
  type Artwork,
  type ArtworkStatus,
  type StatusChange,
} from "../domain/artwork";
import { CurationError } from "../domain/errors";
import {
  isRejectionReason,
  parseApproval,
  rejectionComment,
  type Approval,
  type ApprovedVariant,
} from "../domain/review";
import {
  ARTE_APROVADA,
  ARTE_STATUS_ALTERADO,
  type ArteAprovadaV1,
  type ArteStatusAlteradoV1,
} from "../events";
import type {
  ArtworkRepository,
  RecordAuditLog,
  ReviewQueueRow,
  Submission,
  UserContacts,
  VariantOptions,
} from "./ports";

/** Filas da tela: "para revisar" junta as enviadas e as em revisão. */
export const REVIEW_QUEUES = {
  revisar: ["ENVIADA", "EM_REVISAO"],
  ajustes: ["AJUSTES_SOLICITADOS"],
  aprovadas: ["APROVADA", "PUBLICADA", "DESPUBLICADA"],
  rejeitadas: ["REJEITADA"],
} as const satisfies Record<string, readonly ArtworkStatus[]>;
export type ReviewQueue = keyof typeof REVIEW_QUEUES;

export interface QueueItem extends ReviewQueueRow {
  artistName: string;
  artistEmail: string;
}

export interface ArtworkForReview extends Artwork {
  artistName: string;
  artistEmail: string;
  history: StatusChange[];
  files: (Submission & { url: string })[];
  /** Prévia do último envio (PNG/SVG), 5 minutos. */
  previewUrl: string | null;
  /** Derivados do último envio (gerados no worker), 5 minutos. */
  printUrl: string | null;
  showcaseUrl: string | null;
  /** Contorno (D1): arquivo de corte em SVG, em mm. */
  cutUrl: string | null;
}

interface Target {
  artworkId: string;
  /** Versão vista na tela (concorrência otimista). */
  version: number;
}

interface Deps {
  repository: ArtworkRepository;
  events: EventBus;
  recordAuditLog: RecordAuditLog;
  contacts: UserContacts;
  variantOptions: VariantOptions;
  storage: () => FileStorage;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}

/** Ações da curadoria em /adm/curadoria: só ADMIN, sempre auditadas. */
export function makeReview(deps: Deps) {
  const clock = deps.now ?? (() => new Date());
  const repo = deps.repository;

  async function contact(artistId: string | null) {
    // Arte da casa não passa pela curadoria
    if (!artistId) throw new CurationError("Arte não encontrada.");
    const found = (await deps.contacts([artistId])).get(artistId);
    if (!found) throw new CurationError("Conta do artista não encontrada.");
    return { ...found, id: artistId };
  }

  /**
   * Transição feita pela curadoria: trava a arte, confere a versão vista,
   * grava histórico, auditoria e eventos na mesma transação.
   */
  async function move(
    actor: CurrentUser,
    target: Target,
    to: ArtworkStatus,
    options: {
      comment?: string | null;
      reason?: string | null;
      approval?: Approval;
      action: string;
    },
  ) {
    authorize(actor, ["ADMIN"]);
    await deps.write(async (manager) => {
      const artwork = /^[0-9a-f-]{36}$/i.test(target.artworkId)
        ? await repo.find(manager, target.artworkId, { lock: true })
        : null;
      if (!artwork) throw new CurationError("Arte não encontrada.");
      if (artwork.version !== target.version) {
        throw new CurationError(
          "A arte mudou enquanto você revisava. Confira a versão atual.",
        );
      }
      const at = clock();
      const { artwork: next, change } = transition(artwork, to, {
        actor: "CURADORIA",
        actorId: actor.id,
        comment: options.comment,
        at,
      });
      const updated = { ...next, approval: options.approval ?? next.approval };
      if (!(await repo.update(manager, updated))) {
        throw new CurationError(
          "A arte mudou enquanto você revisava. Confira a versão atual.",
        );
      }
      await repo.appendHistory(manager, artwork.id, [
        { ...change, reason: options.reason ?? null },
      ]);
      const artist = await contact(artwork.artistId);
      const changed: ArteStatusAlteradoV1 = {
        artworkId: artwork.id,
        artistId: artist.id,
        email: artist.email,
        name: artist.name,
        title: artwork.title,
        from: change.from,
        to: change.to,
        comment: change.comment,
      };
      const events: NewEvent[] = [
        {
          type: ARTE_STATUS_ALTERADO,
          version: 1,
          aggregateId: artwork.id,
          payload: changed,
        },
      ];
      if (to === "APROVADA" && options.approval) {
        const files = await repo.submissions(manager, artwork.id);
        const approved: ArteAprovadaV1 = {
          artworkId: artwork.id,
          artistId: artist.id,
          title: artwork.title,
          description: artwork.description,
          format: artwork.format,
          fileKey: files.at(-1)!.key,
          variants: options.approval.variants,
        };
        events.push({
          type: ARTE_APROVADA,
          version: 1,
          aggregateId: artwork.id,
          payload: approved,
        });
      }
      await deps.events.publish(manager, events);
      await deps.recordAuditLog(manager, {
        actorId: actor.id,
        action: options.action,
        entityType: "artwork",
        entityId: artwork.id,
        before: { status: artwork.status },
        after: {
          status: to,
          ...(change.comment && { comment: change.comment }),
          ...(options.reason && { reason: options.reason }),
          ...(options.approval && { variants: options.approval.variants }),
        },
      });
    });
  }

  const totalsOf = (counts: Partial<Record<Artwork["status"], number>>) =>
    Object.fromEntries(
      Object.entries(REVIEW_QUEUES).map(([name, statuses]) => [
        name,
        statuses.reduce((sum, s) => sum + (counts[s] ?? 0), 0),
      ]),
    ) as Record<ReviewQueue, number>;

  return {
    /** Quantas artes há em cada fila (painel do /adm). Só ADMIN. */
    async queueTotals(actor: CurrentUser) {
      authorize(actor, ["ADMIN"]);
      return totalsOf(await repo.countByStatus(await deps.read()));
    },

    /** Fila da curadoria, mais antigas primeiro, com a contagem de cada fila. */
    async queue(actor: CurrentUser, queue: ReviewQueue) {
      authorize(actor, ["ADMIN"]);
      const manager = await deps.read();
      const [rows, counts] = await Promise.all([
        repo.listByStatus(manager, REVIEW_QUEUES[queue], 100),
        repo.countByStatus(manager),
      ]);
      const names = await deps.contacts(rows.map((r) => r.artistId));
      const items: QueueItem[] = rows.map((r) => ({
        ...r,
        artistName: names.get(r.artistId)?.name ?? "Conta removida",
        artistEmail: names.get(r.artistId)?.email ?? "",
      }));
      return { items, totals: totalsOf(counts) };
    },

    /** Arte com arquivos (download de cada envio), histórico e artista. */
    async get(
      actor: CurrentUser,
      id: string,
    ): Promise<ArtworkForReview | null> {
      authorize(actor, ["ADMIN"]);
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      const manager = await deps.read();
      const artwork = await repo.find(manager, id);
      // Arte da casa não aparece na curadoria
      if (!artwork?.artistId) return null;
      const artistId = artwork.artistId;
      const [history, submissions, names] = await Promise.all([
        repo.history(manager, id),
        repo.submissions(manager, id),
        deps.contacts([artistId]),
      ]);
      const storage = deps.storage();
      const ext = (f: Submission) => f.kind.toLowerCase();
      const files = await Promise.all(
        submissions.map(async (f) => ({
          ...f,
          url: await storage.downloadUrl(f.key, {
            expiresInSeconds: 300,
            filename: `${artwork.title}-v${f.number}.${ext(f)}`,
          }),
        })),
      );
      const latest = submissions.at(-1)!;
      const artist = names.get(artistId);
      return {
        ...artwork,
        artistName: artist?.name ?? "Conta removida",
        artistEmail: artist?.email ?? "",
        history,
        files,
        previewUrl:
          latest.kind === "PDF"
            ? null
            : await storage.downloadUrl(latest.key, { expiresInSeconds: 300 }),
        printUrl: latest.printKey
          ? await storage.downloadUrl(latest.printKey, {
              expiresInSeconds: 300,
              filename: `${artwork.title}-impressao.${latest.printKey.split(".").pop()}`,
            })
          : null,
        cutUrl: latest.cutKey
          ? await storage.downloadUrl(latest.cutKey, {
              expiresInSeconds: 300,
              filename: `${artwork.title}-corte.svg`,
            })
          : null,
        showcaseUrl: latest.showcaseKey
          ? await storage.downloadUrl(latest.showcaseKey, {
              expiresInSeconds: 300,
            })
          : null,
      };
    },

    /** ENVIADA → EM_REVISAO: a pessoa assume a revisão. */
    startReview: (actor: CurrentUser, target: Target) =>
      move(actor, target, "EM_REVISAO", {
        action: "curation.revisao_iniciada",
      }),

    /** Aprova com o checklist completo e as variantes com preço. */
    approve: async (
      actor: CurrentUser,
      target: Target & {
        checklist: readonly string[];
        variants: readonly ApprovedVariant[];
      },
    ) => {
      authorize(actor, ["ADMIN"]);
      const invalid = target.variants.find(
        (v) =>
          !deps.variantOptions.isSize(v.size) ||
          !deps.variantOptions.isMaterial(v.material),
      );
      if (invalid) throw new CurationError("Variante fora do catálogo.");
      const approval = parseApproval(target);
      return move(actor, target, "APROVADA", {
        approval,
        action: "curation.arte_aprovada",
      });
    },

    /** Pede ajustes ao artista, com o comentário que ele vai ler. */
    requestChanges: (
      actor: CurrentUser,
      target: Target & { comment: string },
    ) =>
      move(actor, target, "AJUSTES_SOLICITADOS", {
        comment: target.comment,
        action: "curation.ajustes_solicitados",
      }),

    /** Rejeição (final) com motivo e explicação ao artista. */
    reject: async (
      actor: CurrentUser,
      target: Target & { reason: string; comment: string },
    ) => {
      authorize(actor, ["ADMIN"]);
      if (!isRejectionReason(target.reason)) {
        throw new CurationError("Escolha o motivo da rejeição.");
      }
      if (target.comment.trim().length < 3) {
        throw new CurationError("Explique o motivo para o artista.");
      }
      return move(actor, target, "REJEITADA", {
        comment: rejectionComment(target.reason, target.comment),
        reason: target.reason,
        action: "curation.arte_rejeitada",
      });
    },
  };
}
