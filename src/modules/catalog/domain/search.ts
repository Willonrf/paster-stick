import { isMaterial, isSize, type Material, type Size } from "./variant";

export const SORTS = [
  "novidades",
  "mais-vendidos",
  "menor-preco",
  "maior-preco",
  "nome",
] as const;
export type Sort = (typeof SORTS)[number];

export const SORT_LABELS: Record<Sort, string> = {
  novidades: "Novidades",
  "mais-vendidos": "Mais vendidos",
  "menor-preco": "Menor preço",
  "maior-preco": "Maior preço",
  nome: "Nome (A–Z)",
};

export const PAGE_SIZE = 24;

export interface SearchFilters {
  query?: string;
  /** Slug da categoria. */
  category?: string;
  material?: Material;
  size?: Size;
  minPriceCents?: number;
  maxPriceCents?: number;
  sort: Sort;
  page: number;
}

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() || undefined;

/** "12,50" ou "12.5" (reais) → 1250 centavos; inválido → undefined. */
function reaisToCents(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const number = Number(value.replace(",", "."));
  return Number.isFinite(number) && number >= 0 && number <= 100_000
    ? Math.round(number * 100)
    : undefined;
}

/**
 * Lê os filtros da URL de /clientzone/produtos. Valores inválidos são
 * ignorados (link antigo ou editado à mão nunca quebra a página).
 */
export function parseSearchParams(params: Params): SearchFilters {
  const sort = first(params.ordem);
  const page = Number(first(params.pagina));
  const category = first(params.categoria);
  let minPriceCents = reaisToCents(first(params.preco_min));
  let maxPriceCents = reaisToCents(first(params.preco_max));
  if (
    minPriceCents !== undefined &&
    maxPriceCents !== undefined &&
    minPriceCents > maxPriceCents
  ) {
    [minPriceCents, maxPriceCents] = [maxPriceCents, minPriceCents];
  }
  const material = first(params.material);
  const size = first(params.tamanho);
  return {
    query: first(params.busca)?.slice(0, 100),
    category:
      category && /^[a-z0-9-]{1,80}$/.test(category) ? category : undefined,
    material: isMaterial(material) ? material : undefined,
    size: isSize(size) ? size : undefined,
    minPriceCents,
    maxPriceCents,
    sort: SORTS.includes(sort as Sort) ? (sort as Sort) : "novidades",
    page: Number.isInteger(page) && page > 1 ? Math.min(page, 1000) : 1,
  };
}

/** Parâmetros de URL dos filtros (para links de paginação e ordenação). */
export function toSearchParams(filters: SearchFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.query) params.set("busca", filters.query);
  if (filters.category) params.set("categoria", filters.category);
  if (filters.material) params.set("material", filters.material);
  if (filters.size) params.set("tamanho", filters.size);
  if (filters.minPriceCents !== undefined) {
    params.set("preco_min", String(filters.minPriceCents / 100));
  }
  if (filters.maxPriceCents !== undefined) {
    params.set("preco_max", String(filters.maxPriceCents / 100));
  }
  if (filters.sort !== "novidades") params.set("ordem", filters.sort);
  if (filters.page > 1) params.set("pagina", String(filters.page));
  return params;
}
