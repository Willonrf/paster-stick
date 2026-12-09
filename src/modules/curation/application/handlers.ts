import type { EventBus, EventHandler } from "@/shared/events";
import { transition, type ArtworkStatus } from "../domain/artwork";
import { ARTE_STATUS_ALTERADO, type ArteStatusAlteradoV1 } from "../events";
import type { ArtworkRepository, UserContacts } from "./ports";

/** Payload de `produto.publicado`/`produto.despublicado` v1 (catalog). */
interface ProdutoPublicacaoV1 {
  productId: string;
  slug: string;
  artworkId: string | null;
}

/**
 * A arte acompanha o produto que nasceu dela: publicado no catálogo, a arte
 * fica PUBLICADA; despublicado, DESPUBLICADA. Quem move é o SISTEMA.
 */
export function makeCurationHandlers(deps: {
  repository: ArtworkRepository;
  events: EventBus;
  contacts: UserContacts;
  now?: () => Date;
}): EventHandler<ProdutoPublicacaoV1>[] {
  const clock = deps.now ?? (() => new Date());

  const follow = (
    name: string,
    eventType: string,
    to: ArtworkStatus,
  ): EventHandler<ProdutoPublicacaoV1> => ({
    name,
    eventType,
    async handle(event, manager) {
      if (event.version !== 1) {
        throw new Error(`${event.type} v${event.version} não suportado`);
      }
      const { artworkId } = event.payload;
      if (!artworkId) return; // produto da casa, sem arte da curadoria
      const artwork = await deps.repository.find(manager, artworkId, {
        lock: true,
      });
      if (!artwork) throw new Error(`Arte ${artworkId} não encontrada`);
      // Arte da casa: não tem curadoria nem artista para avisar
      if (!artwork.artistId) return;
      if (artwork.status === to) return; // reentrega
      const { artwork: next, change } = transition(artwork, to, {
        actor: "SISTEMA",
        actorId: null,
        at: clock(),
      });
      if (!(await deps.repository.update(manager, next))) {
        throw new Error(`Arte ${artworkId} mudou durante a publicação`);
      }
      await deps.repository.appendHistory(manager, artwork.id, [change]);
      const artistId = artwork.artistId;
      const artist = (await deps.contacts([artistId])).get(artistId);
      if (!artist) return; // conta removida: sem e-mail
      const payload: ArteStatusAlteradoV1 = {
        artworkId: artwork.id,
        artistId,
        email: artist.email,
        name: artist.name,
        title: artwork.title,
        from: change.from,
        to: change.to,
        comment: null,
      };
      await deps.events.publish(manager, [
        {
          type: ARTE_STATUS_ALTERADO,
          version: 1,
          aggregateId: artwork.id,
          payload,
        },
      ]);
    },
  });

  return [
    follow("curation.arte_publicada", "produto.publicado", "PUBLICADA"),
    follow(
      "curation.arte_despublicada",
      "produto.despublicado",
      "DESPUBLICADA",
    ),
  ];
}
