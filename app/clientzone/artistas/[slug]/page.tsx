import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { getArtistProducts } from "@/modules/catalog";
import { getPublicArtistBySlug } from "@/modules/creator";
import { ArtistAvatar } from "../../../_components/artist-avatar";
import { ProductGrid } from "../../../_components/product-card";
import { productCount, socialUrls } from "../../../_lib/artist-links";

// Uma consulta por requisição, compartilhada entre metadata e página
const getArtist = cache(getPublicArtistBySlug);

export async function generateMetadata({
  params,
}: PageProps<"/clientzone/artistas/[slug]">): Promise<Metadata> {
  const artist = await getArtist((await params).slug);
  if (!artist) return { title: "Artista não encontrado | Paster Stick" };
  const description =
    artist.bio?.slice(0, 155) ||
    `Adesivos de ${artist.displayName}, artista parceiro(a) da Paster Stick.`;
  return {
    title: `${artist.displayName} | Artistas Parceiros | Paster Stick`,
    description,
    alternates: { canonical: `/clientzone/artistas/${artist.slug}` },
    openGraph: {
      title: artist.displayName,
      description,
      type: "profile",
      images: artist.avatarUrl ? [artist.avatarUrl] : undefined,
    },
  };
}

export default async function PartnerArtistPage({
  params,
}: PageProps<"/clientzone/artistas/[slug]">) {
  const artist = await getArtist((await params).slug);
  if (!artist) notFound();
  const products = await getArtistProducts(artist.userId);
  const links = socialUrls(artist.socialLinks);

  return (
    <div className="stack-lg">
      <section className="artist-profile">
        <ArtistAvatar
          name={artist.displayName}
          avatarUrl={artist.avatarUrl}
          size={112}
          priority
        />
        <div className="stack">
          <nav aria-label="Navegação estrutural" className="breadcrumb">
            <Link href="/clientzone/artistas">Artistas Parceiros</Link>
          </nav>
          <h1>{artist.displayName}</h1>
          <p className="product-meta">
            Artista parceiro(a) · {productCount(products.length)} à venda
          </p>
          {artist.bio && <p className="artist-bio">{artist.bio}</p>}
          {links.length > 0 && (
            <ul className="artist-links" aria-label="Redes do artista">
              {links.map((link) => (
                <li key={link.label}>
                  <a
                    href={link.href}
                    rel="noopener noreferrer me"
                    target="_blank"
                  >
                    {link.label}: {link.handle}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
      <section className="shelf" aria-labelledby="adesivos">
        <h2 id="adesivos">Adesivos de {artist.displayName}</h2>
        {products.length === 0 ? (
          <p className="empty">Os adesivos deste artista chegam em breve.</p>
        ) : (
          <ProductGrid
            products={products}
            label={`Adesivos de ${artist.displayName}`}
            priorityCount={2}
          />
        )}
      </section>
    </div>
  );
}
