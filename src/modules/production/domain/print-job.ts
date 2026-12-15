/** Etapas do pedido de impressão (um por item do pedido faturado). */
export const STAGES = [
  "NA_FILA",
  "IMPRIMINDO",
  "CORTE_E_ACABAMENTO",
  "CONFERENCIA",
  "CONCLUIDO",
] as const;

export type Stage = (typeof STAGES)[number];

export const STAGE_LABELS: Record<Stage, string> = {
  NA_FILA: "Na fila",
  IMPRIMINDO: "Imprimindo",
  CORTE_E_ACABAMENTO: "Corte e acabamento",
  CONFERENCIA: "Conferência",
  CONCLUIDO: "Concluído",
};

export const isStage = (value: unknown): value is Stage =>
  STAGES.includes(value as Stage);

export class ProductionError extends Error {
  name = "ProductionError";
}

export interface PrintJob {
  id: string;
  orderId: string;
  orderNumber: number;
  sku: string;
  productName: string;
  /** Formato do produto (N6): define o corte e as medidas reais. */
  format: string;
  size: string;
  material: string;
  quantity: number;
  stage: Stage;
  /** Vezes que voltou para a fila por FALHA (mede desperdício). */
  failureCount: number;
  lastFailureReason: string | null;
  createdAt: Date;
  completedAt: Date | null;
  /** Pedido cancelado antes da impressão: sai do quadro e não se move mais. */
  canceledAt: Date | null;
  /** Lote de impressão em que está (null: fora de lote). */
  batchId: string | null;
  version: number;
}

/** Linha do histórico; FALHA aparece só aqui (o trabalho volta para a fila). */
export interface StageChange {
  from: Stage | "FALHA" | null;
  to: Stage | "FALHA" | "CANCELADO";
  actorId: string | null;
  reason: string | null;
  at: Date;
}

/** Próxima etapa do caminho normal; null quando já concluiu. */
export function nextStage(stage: Stage): Stage | null {
  const i = STAGES.indexOf(stage);
  return i < STAGES.length - 1 ? STAGES[i + 1] : null;
}

/** Avança uma etapa (só para a seguinte: nada de pular a conferência). */
export function advance(
  job: PrintJob,
  to: Stage,
  context: { actorId: string; at: Date },
): { job: PrintJob; changes: StageChange[] } {
  if (job.canceledAt) {
    throw new ProductionError(
      "Pedido cancelado: este item saiu da produção. Recarregue o quadro.",
    );
  }
  if (nextStage(job.stage) !== to) {
    throw new ProductionError(
      `O item já está em "${STAGE_LABELS[job.stage]}": recarregue o quadro.`,
    );
  }
  return {
    job: {
      ...job,
      stage: to,
      completedAt: to === "CONCLUIDO" ? context.at : job.completedAt,
    },
    changes: [
      {
        from: job.stage,
        to,
        actorId: context.actorId,
        reason: null,
        at: context.at,
      },
    ],
  };
}

/** Etapas em que a peça pode falhar (já saiu da fila e não concluiu). */
export const CAN_FAIL: readonly Stage[] = [
  "IMPRIMINDO",
  "CORTE_E_ACABAMENTO",
  "CONFERENCIA",
];

/**
 * FALHA: registra o motivo e devolve o trabalho para a fila (reimpressão).
 * O histórico guarda as duas mudanças: etapa → FALHA → NA_FILA.
 */
export function fail(
  job: PrintJob,
  reason: string,
  context: { actorId: string; at: Date },
): { job: PrintJob; changes: StageChange[] } {
  if (job.canceledAt) {
    throw new ProductionError(
      "Pedido cancelado: este item saiu da produção. Recarregue o quadro.",
    );
  }
  const trimmed = reason.trim();
  if (trimmed.length < 3) {
    throw new ProductionError("Descreva o motivo da falha.");
  }
  if (trimmed.length > 300) {
    throw new ProductionError("Motivo muito longo (até 300 caracteres).");
  }
  if (!CAN_FAIL.includes(job.stage)) {
    throw new ProductionError(
      `Só registra falha um item em produção (este está em "${STAGE_LABELS[job.stage]}").`,
    );
  }
  const { actorId, at } = context;
  return {
    job: {
      ...job,
      stage: "NA_FILA",
      failureCount: job.failureCount + 1,
      lastFailureReason: trimmed,
      // Volta à fila fora do lote: entra no próximo
      batchId: null,
    },
    changes: [
      { from: job.stage, to: "FALHA", actorId, reason: trimmed, at },
      { from: "FALHA", to: "NA_FILA", actorId, reason: "Reimpressão", at },
    ],
  };
}
