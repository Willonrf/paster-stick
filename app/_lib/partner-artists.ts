import "server-only";
import { cache } from "react";
import { listArtistsInStore } from "@/modules/catalog";
import { getPublicArtists, type PublicArtist } from "@/modules/creator";

export interface PartnerArtist extends PublicArtist {
  /** Adesivos à venda. */
  products: number;
}

/**
 * Artistas Parceiros: perfis ATIVOS (creator) com produto à venda (catalog),
 * publicação mais recente primeiro. Uma consulta por requisição.
 */
export const listPartnerArtists = cache(async (): Promise<PartnerArtist[]> => {
  const inStore = await listArtistsInStore();
  const profiles = new Map(
    (await getPublicArtists(inStore.map((a) => a.artistId))).map((p) => [
      p.userId,
      p,
    ]),
  );
  return inStore.flatMap(({ artistId, products }) => {
    const profile = profiles.get(artistId);
    return profile ? [{ ...profile, products }] : [];
  });
});
