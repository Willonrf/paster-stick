import { isOrderStatus, type OrderStatus } from "./status";

/** Filtros da lista do /adm/pedidos (vindos da URL). */
export interface AdminOrderFilters {
  status: OrderStatus | null;
  /** Número do pedido (#1001) ou parte do nome/e-mail do cliente. */
  query: string;
  page: number;
}

export const ADMIN_PAGE_SIZE = 30;

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value) ?? "";

/** Lê a URL sem confiar nela: valores fora do esperado viram o padrão. */
export function parseAdminOrderFilters(params: Params): AdminOrderFilters {
  const status = first(params.status);
  const page = Number(first(params.pagina));
  return {
    status: isOrderStatus(status) ? status : null,
    query: first(params.q).trim().slice(0, 100),
    page: Number.isInteger(page) && page >= 1 && page <= 1000 ? page : 1,
  };
}

/** Filtros → query string (links da paginação e dos atalhos de status). */
export function adminOrderSearchParams(
  filters: Partial<AdminOrderFilters>,
): string {
  const params = new URLSearchParams();
  if (filters.status) params.set("status", filters.status);
  if (filters.query) params.set("q", filters.query);
  if (filters.page && filters.page > 1)
    params.set("pagina", String(filters.page));
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** "#1001" ou "1001" busca pelo número; o resto, por nome ou e-mail. */
export function orderNumberQuery(query: string): number | null {
  const match = /^#?(\d{1,9})$/.exec(query.trim());
  return match ? Number(match[1]) : null;
}
