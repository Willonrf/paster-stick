import type { Framing } from "@/shared/framing";
import { isStickerFormat, type StickerFormat } from "@/shared/sticker-format";
import { CurationError } from "./errors";
import { ARTWORK_LICENSE_VERSION } from "./license";
import type { Approval } from "./review";

export const ARTWORK_STATUSES = [
  "RASCUNHO",
  "ENVIADA",
  "EM_REVISAO",
  "AJUSTES_SOLICITADOS",
  "APROVADA",
  "REJEITADA",
  "PUBLICADA",
  "DESPUBLICADA",
] as const;
export type ArtworkStatus = (typeof ARTWORK_STATUSES)[number];

export const ARTWORK_STATUS_LABELS: Record<ArtworkStatus, string> = {
  RASCUNHO: "Rascunho",
  ENVIADA: "Enviada",
  EM_REVISAO: "Em revisão",
  AJUSTES_SOLICITADOS: "Ajustes solicitados",
  APROVADA: "Aprovada",
  REJEITADA: "Rejeitada",
  PUBLICADA: "Publicada",
  DESPUBLICADA: "Despublicada",
};

/** Quem move a arte: o artista, a curadoria (equipe) ou o sistema (catálogo). */
export type ArtworkActor = "ARTISTA" | "CURADORIA" | "SISTEMA";

/**
 * Máquina de estados da curadoria. O artista envia e reenvia depois de
 * ajustes (volta direto para a revisão); a curadoria revisa, aprova, pede
 * ajustes ou rejeita; a publicação acompanha o produto no catálogo.
 */
const TRANSITIONS: Record<
  ArtworkStatus,
  Partial<Record<ArtworkStatus, ArtworkActor>>
> = {
  RASCUNHO: { ENVIADA: "ARTISTA" },
  ENVIADA: { EM_REVISAO: "CURADORIA" },
  EM_REVISAO: {
    APROVADA: "CURADORIA",
    AJUSTES_SOLICITADOS: "CURADORIA",
    REJEITADA: "CURADORIA",
  },
  AJUSTES_SOLICITADOS: { EM_REVISAO: "ARTISTA", REJEITADA: "CURADORIA" },
  APROVADA: { PUBLICADA: "SISTEMA" },
  REJEITADA: {},
  PUBLICADA: { DESPUBLICADA: "SISTEMA" },
  DESPUBLICADA: { PUBLICADA: "SISTEMA" },
};

/** Transições que exigem comentário para o artista (motivo). */
const NEEDS_COMMENT: readonly ArtworkStatus[] = [
  "AJUSTES_SOLICITADOS",
  "REJEITADA",
];

export const canTransition = (
  from: ArtworkStatus,
  to: ArtworkStatus,
  actor: ArtworkActor,
) => TRANSITIONS[from][to] === actor;

/** Próximos status que `actor` pode escolher a partir de `from`. */
export const nextStatuses = (from: ArtworkStatus, actor: ArtworkActor) =>
  (Object.keys(TRANSITIONS[from]) as ArtworkStatus[]).filter(
    (to) => TRANSITIONS[from][to] === actor,
  );

export interface ArtworkFile {
  key: string;
  kind: "PNG" | "PDF" | "SVG";
  size: number;
  width: number | null;
  height: number | null;
  /** Recorte escolhido no editor; null = o arquivo inteiro (PDF e envios antigos). */
  framing: Framing | null;
}

export interface Artwork {
  id: string;
  /** Usuário artista (referência ao identity só por id). */
  /** Null na arte da casa (produto sem artista, enviada pelo ADMIN). */
  artistId: string | null;
  title: string;
  description: string;
  format: StickerFormat;
  status: ArtworkStatus;
  /** Envios (o primeiro e os reenvios após ajustes). */
  submissions: number;
  submittedAt: Date | null;
  /** Checklist e variantes definidos pela curadoria na aprovação. */
  approval: Approval | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

export interface StatusChange {
  from: ArtworkStatus | null;
  to: ArtworkStatus;
  actorId: string | null;
  comment: string | null;
  /** Motivo da rejeição (código), para medir por que as artes não entram. */
  reason?: string | null;
  at: Date;
}

/** Aplica a transição validando ator e comentário; devolve a arte e o histórico. */
export function transition(
  artwork: Artwork,
  to: ArtworkStatus,
  context: {
    actor: ArtworkActor;
    actorId: string | null;
    comment?: string | null;
    at: Date;
  },
): { artwork: Artwork; change: StatusChange } {
  if (!canTransition(artwork.status, to, context.actor)) {
    throw new CurationError(
      `A arte está ${ARTWORK_STATUS_LABELS[artwork.status].toLowerCase()} e não pode ir para ${ARTWORK_STATUS_LABELS[to].toLowerCase()}.`,
    );
  }
  const comment = context.comment?.trim() || null;
  if (NEEDS_COMMENT.includes(to) && (!comment || comment.length < 3)) {
    throw new CurationError("Explique o motivo para o artista.");
  }
  if (comment && comment.length > 1000) {
    throw new CurationError(
      "O comentário pode ter no máximo 1.000 caracteres.",
    );
  }
  return {
    artwork: { ...artwork, status: to, updatedAt: context.at },
    change: {
      from: artwork.status,
      to,
      actorId: context.actorId,
      comment,
      at: context.at,
    },
  };
}

export interface ArtworkDetailsInput {
  title: string;
  description: string;
  format: string;
}

export function parseArtworkDetails(input: ArtworkDetailsInput) {
  const title = input.title.trim().replace(/\s+/g, " ");
  if (title.length < 2 || title.length > 80) {
    throw new CurationError("O título deve ter entre 2 e 80 caracteres.");
  }
  const description = input.description.trim();
  if (description.length > 1000) {
    throw new CurationError("A descrição pode ter no máximo 1.000 caracteres.");
  }
  if (!isStickerFormat(input.format)) {
    throw new CurationError("Escolha o formato do adesivo.");
  }
  return { title, description, format: input.format };
}

/** Todo envio exige a declaração de autoria humana e a licença atual. */
export function assertSubmissionTerms(input: {
  authorshipDeclared: boolean;
  licenseVersion: string;
}) {
  if (!input.authorshipDeclared) {
    throw new CurationError(
      "Confirme a declaração de autoria humana para enviar.",
    );
  }
  if (input.licenseVersion !== ARTWORK_LICENSE_VERSION) {
    throw new CurationError(
      "A licença foi atualizada. Leia a versão atual e aceite de novo.",
    );
  }
}
