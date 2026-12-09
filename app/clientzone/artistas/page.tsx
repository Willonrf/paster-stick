import type { Metadata } from "next";
import { ArtistGrid } from "../../_components/artist-card";
import { listPartnerArtists } from "../../_lib/partner-artists";

export const metadata: Metadata = {
  title: "Artistas Parceiros | Paster Stick",
  description:
    "Conheça quem desenha os adesivos da Paster Stick: artistas independentes, arte feita por gente.",
  alternates: { canonical: "/clientzone/artistas" },
};

export default async function PartnerArtistsPage() {
  const artists = await listPartnerArtists();
  return (
    <div className="stack-lg">
      <section className="store-hero">
        <h1>Artistas Parceiros</h1>
        <p className="lead">
          Na era da IA, o que é humano vale ainda mais. Cada adesivo tem uma
          pessoa por trás, e parte de cada venda vai para ela.
        </p>
      </section>
      {artists.length === 0 ? (
        <p className="empty">
          Os primeiros artistas parceiros chegam à loja em breve.
        </p>
      ) : (
        <ArtistGrid
          artists={artists}
          label="Artistas Parceiros"
          headingLevel={2}
        />
      )}
    </div>
  );
}
