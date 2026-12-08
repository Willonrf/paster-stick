/** Filtros do quadro de produção (impressão em lote por material e tamanho). */
export interface BoardFilters {
  material: string | null;
  size: string | null;
}

type Params = Record<string, string | string[] | undefined>;

const code = (value: string | string[] | undefined) => {
  const v = Array.isArray(value) ? value[0] : value;
  return v && /^[A-Za-z0-9_]{1,30}$/.test(v) ? v : null;
};

export const parseBoardFilters = (params: Params): BoardFilters => ({
  material: code(params.material),
  size: code(params.tamanho),
});

export function boardSearchParams(filters: BoardFilters): string {
  const params = new URLSearchParams();
  if (filters.material) params.set("material", filters.material);
  if (filters.size) params.set("tamanho", filters.size);
  const query = params.toString();
  return query ? `?${query}` : "";
}
