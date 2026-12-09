import { clearCart, getCart } from "@/modules/cart";
import { getProductArtists } from "@/modules/catalog";
import { getArtistCommissions } from "@/modules/creator";
import { hasPrintingStarted } from "@/modules/production";
import type { ArtistsPort, CartPort, PrintingPort } from "../application/ports";

// Funções embrulhadas: os módulos se carregam em ciclo pelo registro de entidades.
export const cartAdapter: CartPort = {
  view: (owner) => getCart(owner),
  clear: (owner) => clearCart(owner),
};

export const printingAdapter: PrintingPort = {
  hasStarted: (orderId) => hasPrintingStarted(orderId),
};

export const artistsAdapter: ArtistsPort = {
  async ofProducts(productIds) {
    const artists = await getProductArtists(productIds);
    const commissions = await getArtistCommissions([
      ...new Set(artists.values()),
    ]);
    return new Map(
      [...artists].map(([productId, artistId]) => [
        productId,
        { artistId, commissionBps: commissions.get(artistId)! },
      ]),
    );
  },
};
