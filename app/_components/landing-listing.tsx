import Link from "next/link";
import type { SearchResult } from "@/modules/catalog";
import { breadcrumbLd } from "../_lib/structured-data";
import { JsonLd } from "./json-ld";
import { ProductGrid } from "./product-card";

/**
 * Página de entrada indexável (categoria, material): título, introdução,
 * adesivos à venda e paginação. Os filtros completos ficam em /adesivos.
 */
export function LandingListing({
  heading,
  intro,
  crumb,
  result,
  page,
  pathOf,
  filterHref,
}: {
  heading: string;
  /** Parágrafos separados por linha em branco. */
  intro: string;
  crumb: { name: string; path: string };
  result: SearchResult;
  page: number;
  pathOf: (page: number) => string;
  filterHref: string;
}) {
  const paragraphs = intro
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  return (
    <div className="stack-lg">
      <JsonLd
        data={breadcrumbLd([{ name: "Adesivos", path: "/adesivos" }, crumb])}
      />
      <section className="stack">
        <nav aria-label="Navegação estrutural" className="breadcrumb">
          <Link href="/adesivos">Adesivos</Link>
        </nav>
        <h1>{heading}</h1>
        {paragraphs.map((p) => (
          <p key={p} className="lead">
            {p}
          </p>
        ))}
        <p className="muted">
          {result.total === 1 ? "1 adesivo" : `${result.total} adesivos`} ·{" "}
          <Link href={filterHref}>Filtrar por material, tamanho e preço</Link>
        </p>
      </section>

      {result.items.length === 0 ? (
        <p className="empty">
          Nenhum adesivo aqui ainda. <Link href="/adesivos">Ver todos</Link>
        </p>
      ) : (
        <ProductGrid
          products={result.items}
          label={heading}
          priorityCount={2}
          headingLevel={2}
        />
      )}
      {result.pageCount > 1 && (
        <nav aria-label="Paginação" className="pagination">
          {page > 1 && (
            <Link href={pathOf(page - 1)} rel="prev">
              Anterior
            </Link>
          )}
          <span>
            Página {page} de {result.pageCount}
          </span>
          {page < result.pageCount && (
            <Link href={pathOf(page + 1)} rel="next">
              Próxima
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
