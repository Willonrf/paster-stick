/** Estados do pedido (máquina de estados explícita, ver AGENTS.md). */
export const ORDER_STATUSES = [
  "CRIADO",
  "AGUARDANDO_PAGAMENTO",
  "PAGO",
  "FATURADO",
  "EM_PRODUCAO",
  "PRONTO_PARA_ENVIO",
  "ENVIADO",
  "ENTREGUE",
  "CANCELADO",
  "EXPIRADO",
  "REEMBOLSADO",
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

const TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  // CRIADO → EXPIRADO: cobrança nunca gerada dentro do prazo
  CRIADO: ["AGUARDANDO_PAGAMENTO", "CANCELADO", "EXPIRADO"],
  AGUARDANDO_PAGAMENTO: ["PAGO", "CANCELADO", "EXPIRADO"],
  PAGO: ["FATURADO", "CANCELADO", "REEMBOLSADO"],
  FATURADO: ["EM_PRODUCAO", "CANCELADO", "REEMBOLSADO"],
  EM_PRODUCAO: ["PRONTO_PARA_ENVIO"],
  PRONTO_PARA_ENVIO: ["ENVIADO"],
  ENVIADO: ["ENTREGUE"],
  ENTREGUE: [],
  CANCELADO: [],
  EXPIRADO: [],
  REEMBOLSADO: [],
};

export const canTransition = (from: OrderStatus, to: OrderStatus) =>
  TRANSITIONS[from].includes(to);

export const isOrderStatus = (value: unknown): value is OrderStatus =>
  ORDER_STATUSES.includes(value as OrderStatus);

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  CRIADO: "Pedido criado",
  AGUARDANDO_PAGAMENTO: "Aguardando pagamento",
  PAGO: "Pagamento confirmado",
  FATURADO: "Nota fiscal emitida",
  EM_PRODUCAO: "Em produção",
  PRONTO_PARA_ENVIO: "Pronto para envio",
  ENVIADO: "Enviado",
  ENTREGUE: "Entregue",
  CANCELADO: "Cancelado",
  EXPIRADO: "Expirado",
  REEMBOLSADO: "Reembolsado",
};

/** Ainda dá para pagar (dentro do prazo, conferido à parte). */
export const AWAITING_PAYMENT: readonly OrderStatus[] = [
  "CRIADO",
  "AGUARDANDO_PAGAMENTO",
];

/**
 * Podem ser cancelados (N10): livre até a impressão começar. Em FATURADO, o
 * caso de uso ainda confere com a produção que nenhum item foi impresso.
 */
export const CANCELLABLE: readonly OrderStatus[] = [
  "CRIADO",
  "AGUARDANDO_PAGAMENTO",
  "PAGO",
  "FATURADO",
];

/** Pagos (contam como venda: selo "Mais Vendido"). */
/** Pedidos que não mudam mais (a conta do cliente pode ser excluída). */
export const FINISHED: readonly OrderStatus[] = [
  "ENTREGUE",
  "CANCELADO",
  "EXPIRADO",
  "REEMBOLSADO",
];

export const SOLD: readonly OrderStatus[] = [
  "PAGO",
  "FATURADO",
  "EM_PRODUCAO",
  "PRONTO_PARA_ENVIO",
  "ENVIADO",
  "ENTREGUE",
];

/** Caminho feliz, na ordem em que o cliente vê na linha do tempo. */
const HAPPY_PATH: readonly OrderStatus[] = [
  "CRIADO",
  "AGUARDANDO_PAGAMENTO",
  "PAGO",
  "FATURADO",
  "EM_PRODUCAO",
  "PRONTO_PARA_ENVIO",
  "ENVIADO",
  "ENTREGUE",
];

export interface TimelineStep {
  status: OrderStatus;
  label: string;
  state: "done" | "current" | "pending";
  at: Date | null;
}

/**
 * Linha do tempo do cliente: etapas do caminho feliz com a data em que cada uma
 * aconteceu; um pedido encerrado fora dele (cancelado, expirado, reembolsado)
 * mostra só o que aconteceu, terminando no estado final.
 */
export function orderTimeline(
  status: OrderStatus,
  history: readonly { to: OrderStatus; at: Date }[],
): TimelineStep[] {
  const reachedAt = new Map(history.map((h) => [h.to, h.at]));
  const step = (s: OrderStatus, state: TimelineStep["state"]) => ({
    status: s,
    label: ORDER_STATUS_LABELS[s],
    state,
    at: reachedAt.get(s) ?? null,
  });
  if (!HAPPY_PATH.includes(status)) {
    return history.map((h) => step(h.to, h.to === status ? "current" : "done"));
  }
  const current = HAPPY_PATH.indexOf(status);
  return HAPPY_PATH.map((s, i) =>
    step(s, i < current ? "done" : i === current ? "current" : "pending"),
  );
}
