import type { Metadata } from "next";
import Link from "next/link";
import { getShowcase, type ProductSummary } from "@/modules/catalog";
import { ArtistGrid } from "../_components/artist-card";
import { JsonLd } from "../_components/json-ld";
import { ProductGrid } from "../_components/product-card";
import { getCompany } from "../_lib/company";
import { listPartnerArtists } from "../_lib/partner-artists";
import { organizationLd, websiteLd } from "../_lib/structured-data";

export const metadata: Metadata = {
  title: "Paster Stick | Adesivos de artistas independentes",
  description:
    "Adesivos de vinil fosco, brilho e holográfico com arte de artistas independentes. Na era da IA, o que é humano vale ainda mais.",
  alternates: { canonical: "/" },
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
  const [{ featured, newest, bestSellers, categories }, artists, company] =
    await Promise.all([getShowcase(), listPartnerArtists(), getCompany()]);
  const empty = newest.length === 0;
  return (
    <div className="stack-lg">
      <JsonLd data={[organizationLd(company), websiteLd()]} />
      <section className="store-hero">
        <h1>Adesivos de artistas independentes</h1>
        <p className="lead">
          Na era da IA, o que é <strong>humano</strong> vale ainda mais. Cada
          adesivo tem um artista de verdade por trás, impresso em vinil fosco,
          brilho ou holográfico.
        </p>
        <form action="/adesivos" role="search" className="search">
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
              <Link key={c.id} href={`/adesivos?categoria=${c.slug}`}>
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
            more="/adesivos"
          />
          <Section
            id="mais-vendidos"
            title="Mais vendidos"
            products={bestSellers}
            more="/adesivos?ordem=mais-vendidos"
          />
          {artists.length > 0 && (
            <section className="shelf" aria-labelledby="artistas">
              <div className="page-head">
                <h2 id="artistas">Artistas Parceiros</h2>
                <Link href="/artistas">Ver todos</Link>
              </div>
              <ArtistGrid
                artists={artists.slice(0, 6)}
                label="Artistas Parceiros"
              />
            </section>
          )}
        </>
      )}

      <ul className="trust" aria-label="Por que comprar aqui">
        <li>
          <strong>Pix na hora</strong> ou cartão em até 3x
        </li>
        <li>
          <strong>Entrega em todo o Brasil</strong> pelos Correios
        </li>
        <li>
          <strong>7 dias para desistir</strong>, sem complicação
        </li>
      </ul>

      <section className="banner" aria-labelledby="para-artistas">
        <h2 id="para-artistas">Você desenha? Venda seus adesivos aqui.</h2>
        <p>
          A gente imprime, envia e repassa a sua comissão. Você cuida da arte.
        </p>
        <Link href="/manifesto#para-artistas" className="btn btn-cta">
          Quero vender minha arte
        </Link>
      </section>
    </div>
  );
}
