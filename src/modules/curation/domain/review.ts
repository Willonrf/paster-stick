import { CurationError } from "./errors";

/** O que a curadoria confere antes de aprovar (todos obrigatórios). */
export const REVIEW_CHECKLIST = [
  {
    id: "arquivo",
    label: "Arquivo pronto para impressão: proporção, sangria e resolução",
  },
  {
    id: "autoria",
    label: "Sem indício de geração por IA (traço, detalhes, coerência)",
  },
  {
    id: "originalidade",
    label: "Original: não copia obra, marca ou personagem de terceiros",
  },
  {
    id: "conteudo",
    label:
      "Conteúdo permitido na loja (sem ódio, violência ou conteúdo adulto)",
  },
] as const;
export type ChecklistItem = (typeof REVIEW_CHECKLIST)[number]["id"];

/** Motivos de rejeição (medem por que as artes não entram). */
export const REJECTION_REASONS = {
  SUSPEITA_IA: "Suspeita de geração por IA",
  PLAGIO: "Plágio ou cópia de outra obra",
  MARCA: "Marca ou personagem de terceiros",
  CONTEUDO: "Conteúdo proibido",
  QUALIDADE: "Qualidade insuficiente para impressão",
  OUTRO: "Outro motivo",
} as const;
export type RejectionReason = keyof typeof REJECTION_REASONS;

export const isRejectionReason = (value: unknown): value is RejectionReason =>
  typeof value === "string" && Object.hasOwn(REJECTION_REASONS, value);

/** Variante definida na aprovação: vira o produto em rascunho no catálogo. */
export interface ApprovedVariant {
  size: string;
  material: string;
  priceCents: number;
}

export interface Approval {
  checklist: ChecklistItem[];
  variants: ApprovedVariant[];
}

/** Maior preço aceito por adesivo: R$ 1.000,00 (o mesmo limite do catálogo). */
const MAX_PRICE_CENTS = 100_000;

export function parseApproval(input: {
  checklist: readonly string[];
  variants: readonly ApprovedVariant[];
}): Approval {
  const missing = REVIEW_CHECKLIST.filter(
    (item) => !input.checklist.includes(item.id),
  );
  if (missing.length) {
    throw new CurationError(
      `Confira todos os itens antes de aprovar: falta "${missing[0].label}".`,
    );
  }
  if (input.variants.length === 0) {
    throw new CurationError("Defina o preço de ao menos uma variante.");
  }
  const seen = new Set<string>();
  for (const v of input.variants) {
    if (
      !Number.isInteger(v.priceCents) ||
      v.priceCents < 1 ||
      v.priceCents > MAX_PRICE_CENTS
    ) {
      throw new CurationError("Use preços entre R$ 0,01 e R$ 1.000,00.");
    }
    const key = `${v.size}/${v.material}`;
    if (seen.has(key)) throw new CurationError("Variante repetida.");
    seen.add(key);
  }
  return {
    checklist: REVIEW_CHECKLIST.map((item) => item.id),
    variants: input.variants.map((v) => ({ ...v })),
  };
}

/** Comentário da rejeição como o artista lê: motivo + explicação. */
export const rejectionComment = (reason: RejectionReason, comment: string) =>
  `${REJECTION_REASONS[reason]}. ${comment.trim()}`;
