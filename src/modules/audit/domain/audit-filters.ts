/** Filtros do /adm/auditoria, lidos da URL (GET). */
export interface AuditFilters {
  /** Contexto da ação (`ordering` em `ordering.pedido_cancelado`). */
  context: string | null;
  /** Id da entidade (exato) ou trecho da ação. */
  search: string | null;
  page: number;
}

export const AUDIT_PAGE_SIZE = 50;

/** Contextos que gravam auditoria, com o nome que a equipe lê. */
export const AUDIT_CONTEXTS: Record<string, string> = {
  identity: "Contas e papéis",
  catalog: "Catálogo",
  pricing: "Descontos e cupons",
  ordering: "Pedidos",
  production: "Produção",
  shipping: "Expedição",
  creator: "Artistas",
  curation: "Curadoria",
  payout: "Repasses",
  fila: "Fila de eventos",
};

type Params = Record<string, string | string[] | undefined>;
const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export function parseAuditFilters(params: Params): AuditFilters {
  const context = first(params.contexto);
  const search = first(params.busca).slice(0, 100);
  const page = Number.parseInt(first(params.pagina), 10);
  return {
    context: context in AUDIT_CONTEXTS ? context : null,
    search: search || null,
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}

/** Query string dos filtros (links de paginação), sem os valores padrão. */
export function auditSearchParams(filters: AuditFilters) {
  const params = new URLSearchParams();
  if (filters.context) params.set("contexto", filters.context);
  if (filters.search) params.set("busca", filters.search);
  if (filters.page > 1) params.set("pagina", String(filters.page));
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** `ordering.pedido_cancelado` → "pedido cancelado". */
export const actionLabel = (action: string) =>
  action.slice(action.indexOf(".") + 1).replaceAll("_", " ");
