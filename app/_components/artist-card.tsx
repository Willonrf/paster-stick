import Link from "next/link";
import { productCount } from "../_lib/artist-links";
import type { PartnerArtist } from "../_lib/partner-artists";
import { ArtistAvatar } from "./artist-avatar";

/** Lista de Artistas Parceiros (página própria e vitrine). */
export function ArtistGrid({
  artists,
  label,
  headingLevel = 3,
}: {
  artists: PartnerArtist[];
  label: string;
  headingLevel?: 2 | 3;
}) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  return (
    <ul className="artist-grid" aria-label={label}>
      {artists.map((artist) => (
        <li key={artist.slug} className="card artist-card">
          <ArtistAvatar
            name={artist.displayName}
            avatarUrl={artist.avatarUrl}
          />
          <div className="artist-card-body">
            <Heading className="artist-card-name">
              <Link href={`/clientzone/artistas/${artist.slug}`}>
                {artist.displayName}
              </Link>
            </Heading>
            {artist.bio && <p className="artist-card-bio">{artist.bio}</p>}
            <p className="product-meta">{productCount(artist.products)}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
