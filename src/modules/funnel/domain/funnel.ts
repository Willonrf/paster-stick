/**
 * Funil de compra (U1): contagens por dia, sem cookie e sem identificador
 * pessoal. Cada etapa é um fato contado uma vez quando acontece; a taxa de
 * passagem compara totais de etapas vizinhas no mesmo período.
 */
export const FUNNEL_STEPS = [
  "produto_visto",
  "item_adicionado",
  "checkout_aberto",
  "pedido_criado",
  "pagamento_gerado",
  "pago",
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export const FUNNEL_LABELS: Record<FunnelStep, string> = {
  produto_visto: "Produto visto",
  item_adicionado: "Item adicionado ao carrinho",
  checkout_aberto: "Checkout aberto",
  pedido_criado: "Pedido criado",
  pagamento_gerado: "Pagamento gerado",
  pago: "Pedido pago",
};

/** Robôs conhecidos, monitores e ferramentas de linha de comando. */
const NOT_A_PERSON =
  /bot|crawl|spider|slurp|facebookexternalhit|embedly|preview|lighthouse|pagespeed|monitor|uptime|curl|wget|python|go-http|axios|node-fetch|okhttp|java\//i;

/**
 * A renderização da página é uma visita de pessoa? Não contam a pré-busca do
 * Next.js (o link apareceu na tela), a nova renderização depois de uma Server
 * Action (a pessoa já está na página) nem robôs.
 */
export function isCountedView(header: (name: string) => string | null) {
  if (header("next-action")) return false;
  if (header("next-router-prefetch")) return false;
  const purpose = `${header("purpose") ?? ""} ${header("sec-purpose") ?? ""}`;
  if (/prefetch|prerender/i.test(purpose)) return false;
  const agent = header("user-agent") ?? "";
  return agent !== "" && !NOT_A_PERSON.test(agent);
}

const DAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Sao_Paulo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** Dia (AAAA-MM-DD) no horário de Brasília: a loja fecha o dia por ele. */
export const funnelDay = (at: Date) => DAY.format(at);

/** Primeiro dia de um período de `days` dias que termina hoje. */
export const periodFirstDay = (days: number, now: Date) =>
  funnelDay(new Date(now.getTime() - (days - 1) * 86_400_000));

export interface FunnelRow {
  step: FunnelStep;
  label: string;
  count: number;
  /** Parte da etapa anterior que chegou aqui (0 a 1); null na primeira ou sem base. */
  rate: number | null;
}

export interface FunnelReport {
  rows: FunnelRow[];
  /** Pedidos pagos sobre produtos vistos; null sem visitas. */
  conversion: number | null;
}

const ratio = (part: number, whole: number) =>
  whole > 0 ? part / whole : null;

export function funnelReport(
  totals: Partial<Record<FunnelStep, number>>,
): FunnelReport {
  const rows = FUNNEL_STEPS.map((step, i) => {
    const count = totals[step] ?? 0;
    const previous = i === 0 ? null : (totals[FUNNEL_STEPS[i - 1]] ?? 0);
    return {
      step,
      label: FUNNEL_LABELS[step],
      count,
      rate: previous === null ? null : ratio(count, previous),
    };
  });
  return {
    rows,
    conversion: ratio(totals.pago ?? 0, totals.produto_visto ?? 0),
  };
}

/** Taxa em porcentagem com uma casa (pt-BR); "—" sem base. */
export const formatRate = (rate: number | null) =>
  rate === null
    ? "—"
    : `${(rate * 100).toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      })}%`;
