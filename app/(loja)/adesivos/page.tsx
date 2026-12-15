import type { Metadata } from "next";
import Link from "next/link";
import {
  MATERIALS,
  MATERIAL_LABELS,
  SIZES,
  SIZE_LABELS,
  SORTS,
  SORT_LABELS,
  listStoreCategories,
  parseSearchParams,
  searchProducts,
  toSearchParams,
  type SearchFilters,
} from "@/modules/catalog";
import { ProductGrid } from "../../_components/product-card";

const description =
  "Busque adesivos por categoria, material, tamanho e preço. Arte de artistas independentes.";

/**
 * A listagem sem filtros (e suas páginas) é indexada; combinações de filtros
 * ficam fora do índice, mas os links delas são seguidos.
 */
export async function generateMetadata({
  searchParams,
}: PageProps<"/adesivos">): Promise<Metadata> {
  const filters = parseSearchParams(await searchParams);
  const filtered =
    toSearchParams({ ...filters, sort: "novidades", page: 1 }).size > 0;
  return {
    title: "Adesivos | Paster Stick",
    description,
    alternates: {
      canonical: filtered
        ? "/adesivos"
        : pageHref({ ...filters, sort: "novidades" }, filters.page),
    },
    robots: filtered ? { index: false, follow: true } : undefined,
  };
}

const reais = (cents: number | undefined) =>
  cents === undefined ? "" : String(cents / 100);

/** Filtros aplicados, cada um com o endereço da busca sem ele. */
function activeFilters(
  filters: SearchFilters,
  categoryName: (slug: string) => string,
) {
  const without = (patch: Partial<SearchFilters>) =>
    pageHref({ ...filters, ...patch }, 1);
  const formatReais = (cents: number) =>
    (cents / 100).toLocaleString("pt-BR", {
      style: "currency",
      currency: "BRL",
    });
  return [
    filters.query && {
      label: `“${filters.query}”`,
      href: without({ query: undefined }),
    },
    filters.category && {
      label: categoryName(filters.category),
      href: without({ category: undefined }),
    },
    filters.material && {
      label: MATERIAL_LABELS[filters.material],
      href: without({ material: undefined }),
    },
    filters.size && {
      label: SIZE_LABELS[filters.size],
      href: without({ size: undefined }),
    },
    filters.minPriceCents !== undefined && {
      label: `A partir de ${formatReais(filters.minPriceCents)}`,
      href: without({ minPriceCents: undefined }),
    },
    filters.maxPriceCents !== undefined && {
      label: `Até ${formatReais(filters.maxPriceCents)}`,
      href: without({ maxPriceCents: undefined }),
    },
  ].filter((f): f is { label: string; href: string } => Boolean(f));
}

function pageHref(filters: SearchFilters, page: number) {
  const query = toSearchParams({ ...filters, page }).toString();
  return query ? `/adesivos?${query}` : "/adesivos";
}

export default async function ProductsPage({
  searchParams,
}: PageProps<"/adesivos">) {
  const filters = parseSearchParams(await searchParams);
  const [result, categories] = await Promise.all([
    searchProducts(filters),
    listStoreCategories(),
  ]);
  const filtered =
    toSearchParams({ ...filters, sort: "novidades", page: 1 }).size > 0;
  const active = activeFilters(
    filters,
    (slug) => categories.find((c) => c.slug === slug)?.name ?? slug,
  );

  return (
    <div className="catalog-layout">
      <div className="catalog-head">
        <h1>Adesivos</h1>
        <p className="muted" role="status">
          {result.total === 1
            ? "1 adesivo encontrado"
            : `${result.total} adesivos encontrados`}
        </p>
      </div>

      {/* No celular os filtros ficam recolhidos (abertos se houver filtro ativo) */}
      <details className="filters-panel" open={filtered || undefined}>
        <summary className="btn btn-outline btn-sm">
          Filtrar e ordenar{active.length > 0 && ` (${active.length})`}
        </summary>
        <form className="filters card" aria-label="Filtros" method="get">
          <div className="field">
            <label htmlFor="f-busca">Buscar</label>
            <input
              id="f-busca"
              name="busca"
              type="search"
              defaultValue={filters.query}
            />
          </div>
          <div className="field">
            <label htmlFor="f-categoria">Categoria</label>
            <select
              id="f-categoria"
              name="categoria"
              defaultValue={filters.category ?? ""}
            >
              <option value="">Todas</option>
              {categories.map((c) => (
                <option key={c.id} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-material">Material</label>
            <select
              id="f-material"
              name="material"
              defaultValue={filters.material ?? ""}
            >
              <option value="">Todos</option>
              {MATERIALS.map((m) => (
                <option key={m} value={m}>
                  {MATERIAL_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="f-tamanho">Tamanho</label>
            <select
              id="f-tamanho"
              name="tamanho"
              defaultValue={filters.size ?? ""}
            >
              <option value="">Todos</option>
              {SIZES.map((s) => (
                <option key={s} value={s}>
                  {SIZE_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <fieldset className="price-range">
            <legend>Preço (R$)</legend>
            <div className="form-row">
              <div className="field">
                <label htmlFor="f-min">Mínimo</label>
                <input
                  id="f-min"
                  name="preco_min"
                  inputMode="decimal"
                  defaultValue={reais(filters.minPriceCents)}
                />
              </div>
              <div className="field">
                <label htmlFor="f-max">Máximo</label>
                <input
                  id="f-max"
                  name="preco_max"
                  inputMode="decimal"
                  defaultValue={reais(filters.maxPriceCents)}
                />
              </div>
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor="f-ordem">Ordenar por</label>
            <select id="f-ordem" name="ordem" defaultValue={filters.sort}>
              {SORTS.map((s) => (
                <option key={s} value={s}>
                  {SORT_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <button className="btn btn-outline">Aplicar filtros</button>
          {filtered && <Link href="/adesivos">Limpar filtros</Link>}
        </form>
      </details>

      <div className="catalog-results">
        {active.length > 0 && (
          <nav aria-label="Filtros aplicados" className="chips chips-start">
            {active.map((f) => (
              <Link key={f.href} href={f.href} className="chip-remove">
                {f.label}
                <span aria-hidden="true"> ×</span>
                <span className="visually-hidden"> (remover filtro)</span>
              </Link>
            ))}
          </nav>
        )}
        {result.items.length === 0 ? (
          <p className="empty">
            Nenhum adesivo com esses filtros.{" "}
            <Link href="/adesivos">Ver todos</Link>
          </p>
        ) : (
          <ProductGrid
            products={result.items}
            label="Resultados"
            priorityCount={2}
            headingLevel={2}
          />
        )}
        {result.pageCount > 1 && (
          <nav aria-label="Paginação" className="pagination">
            {filters.page > 1 && (
              <Link href={pageHref(filters, filters.page - 1)} rel="prev">
                Anterior
              </Link>
            )}
            <span>
              Página {filters.page} de {result.pageCount}
            </span>
            {filters.page < result.pageCount && (
              <Link href={pageHref(filters, filters.page + 1)} rel="next">
                Próxima
              </Link>
            )}
          </nav>
        )}
      </div>
    </div>
  );
}
