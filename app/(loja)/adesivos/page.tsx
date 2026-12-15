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
import { Drawer } from "../../_components/drawer";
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

  const formProps = { filters, categories, filtered };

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

      {/* No celular os filtros abrem num painel lateral; sem JavaScript, o
          link leva ao formulário da página (#filtros). No desktop ficam na lateral */}
      <Drawer
        title="Filtrar e ordenar"
        side="left"
        trigger={
          <>Filtrar e ordenar{active.length > 0 && ` (${active.length})`}</>
        }
        triggerLabel={
          active.length > 0
            ? `Filtrar e ordenar (${active.length} aplicados)`
            : "Filtrar e ordenar"
        }
        triggerClassName="btn btn-outline btn-sm filters-open"
        fallbackHref="#filtros"
      >
        <FilterForm {...formProps} prefix="m-" className="filters" />
      </Drawer>
      <FilterForm
        {...formProps}
        prefix="f-"
        id="filtros"
        className="filters card filters-inline"
      />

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

/** Formulário dos filtros (GET): no painel do celular e na lateral do desktop. */
function FilterForm({
  filters,
  categories,
  filtered,
  prefix,
  id,
  className,
}: {
  filters: SearchFilters;
  categories: { id: string; slug: string; name: string }[];
  filtered: boolean;
  /** Prefixo dos ids dos campos (o formulário aparece duas vezes na página). */
  prefix: string;
  id?: string;
  className: string;
}) {
  return (
    <form
      id={id}
      className={className}
      aria-label="Filtros"
      method="get"
      action="/adesivos"
    >
      <div className="field">
        <label htmlFor={`${prefix}busca`}>Buscar</label>
        <input
          id={`${prefix}busca`}
          name="busca"
          type="search"
          defaultValue={filters.query}
        />
      </div>
      <div className="field">
        <label htmlFor={`${prefix}categoria`}>Categoria</label>
        <select
          id={`${prefix}categoria`}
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
        <label htmlFor={`${prefix}material`}>Material</label>
        <select
          id={`${prefix}material`}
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
        <label htmlFor={`${prefix}tamanho`}>Tamanho</label>
        <select
          id={`${prefix}tamanho`}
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
            <label htmlFor={`${prefix}min`}>Mínimo</label>
            <input
              id={`${prefix}min`}
              name="preco_min"
              inputMode="decimal"
              defaultValue={reais(filters.minPriceCents)}
            />
          </div>
          <div className="field">
            <label htmlFor={`${prefix}max`}>Máximo</label>
            <input
              id={`${prefix}max`}
              name="preco_max"
              inputMode="decimal"
              defaultValue={reais(filters.maxPriceCents)}
            />
          </div>
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={`${prefix}ordem`}>Ordenar por</label>
        <select id={`${prefix}ordem`} name="ordem" defaultValue={filters.sort}>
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
  );
}
