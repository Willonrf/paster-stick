import type { Metadata } from "next";
import Link from "next/link";
import { getShowcase, type ProductSummary } from "@/modules/catalog";
import { ArtistGrid } from "../_components/artist-card";
import { ProductGrid } from "../_components/product-card";
import { listPartnerArtists } from "../_lib/partner-artists";

export const metadata: Metadata = {
  title: "Loja | Paster Stick",
  description:
    "Adesivos de artistas independentes, impressos em alta qualidade. Arte humana em vinil fosco, brilho e holográfico.",
};

function Section({
  id,
  title,
  products,
  priorityCount = 0,
  more,
}: {
  id: string;
  title: string;
  products: ProductSummary[];
  priorityCount?: number;
  more?: string;
}) {
  if (products.length === 0) return null;
  return (
    <section className="shelf" aria-labelledby={id}>
      <div className="page-head">
        <h2 id={id}>{title}</h2>
        {more && <Link href={more}>Ver todos</Link>}
      </div>
      <ProductGrid
        products={products}
        label={title}
        priorityCount={priorityCount}
      />
    </section>
  );
}

export default async function StorePage() {
  const [{ featured, newest, bestSellers, categories }, artists] =
    await Promise.all([getShowcase(), listPartnerArtists()]);
  const empty = newest.length === 0;
  return (
    <div className="stack-lg">
      <section className="store-hero">
        <h1>Adesivos feitos por gente, não por algoritmo.</h1>
        <p className="lead">
          Cada arte tem um artista de verdade por trás. Escolha a sua e cole no
          mundo.
        </p>
        <form action="/clientzone/produtos" role="search" className="search">
          <label htmlFor="busca" className="visually-hidden">
            Buscar adesivos
          </label>
          <input
            id="busca"
            name="busca"
            type="search"
            placeholder="Buscar adesivos"
          />
          <button className="btn btn-outline">Buscar</button>
        </form>
        {categories.length > 0 && (
          <nav aria-label="Categorias" className="chips">
            {categories.map((c) => (
              <Link
                key={c.id}
                href={`/clientzone/produtos?categoria=${c.slug}`}
              >
                {c.name}
              </Link>
            ))}
          </nav>
        )}
      </section>

      {empty ? (
        <p className="empty">
          A loja está sendo preparada. Os primeiros adesivos chegam em breve.
        </p>
      ) : (
        <>
          <Section
            id="destaques"
            title="Destaques"
            products={featured}
            priorityCount={2}
          />
          <Section
            id="novidades"
            title="Novidades"
            products={newest}
            priorityCount={featured.length ? 0 : 2}
            more="/clientzone/produtos"
          />
          <Section
            id="mais-vendidos"
            title="Mais vendidos"
            products={bestSellers}
            more="/clientzone/produtos?ordem=mais-vendidos"
          />
          {artists.length > 0 && (
            <section className="shelf" aria-labelledby="artistas">
              <div className="page-head">
                <h2 id="artistas">Artistas Parceiros</h2>
                <Link href="/clientzone/artistas">Ver todos</Link>
              </div>
              <ArtistGrid
                artists={artists.slice(0, 6)}
                label="Artistas Parceiros"
              />
            </section>
          )}
        </>
      )}
    </div>
  );
}
