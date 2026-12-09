import type { EventHandler } from "@/shared/events";
import { isStickerFormat } from "@/shared/sticker-format";
import { slugify, uniqueSlug } from "@/shared/slug";
import { applyInput } from "../domain/product";
import { isMaterial, isSize } from "../domain/variant";
import type { CatalogRepository, RecordAuditLog } from "./ports";

/** Payload de `arte.aprovada` v1 (publicado pelo módulo curation). */
interface ArteAprovadaV1 {
  artworkId: string;
  artistId: string;
  title: string;
  description: string;
  format: string;
  fileKey: string;
  variants: { size: string; material: string; priceCents: number }[];
}

/**
 * Arte aprovada vira produto em RASCUNHO ligado ao artista, com as variantes
 * e os preços da curadoria. A imagem de vitrine é a gerada da arte (com a
 * marca d'água), se já existe; a equipe completa a categoria (e a imagem,
 * no PDF) e publica no /adm/catalogo.
 */
export function makeCatalogHandlers(deps: {
  repository: CatalogRepository;
  recordAuditLog: RecordAuditLog;
  /** Endereço da vitrine gerada da arte (API pública do curation). */
  showcaseUrl: (artworkId: string) => Promise<string | null>;
}): EventHandler<ArteAprovadaV1>[] {
  return [
    {
      name: "catalog.cria_produto_da_arte",
      eventType: "arte.aprovada",
      async handle(event, manager) {
        if (event.version !== 1) {
          throw new Error(`${event.type} v${event.version} não suportado`);
        }
        const art = event.payload;
        // Reentrega do evento: o produto da arte já existe
        if (await deps.repository.findByArtwork(manager, art.artworkId)) {
          return;
        }
        if (!isStickerFormat(art.format)) {
          throw new Error(`Formato desconhecido: ${art.format}`);
        }
        const imageUrl = await deps.showcaseUrl(art.artworkId);
        const slug = await uniqueSlug(slugify(art.title), (s) =>
          deps.repository.slugTaken(manager, s),
        );
        const product = applyInput(
          {
            id: "",
            slug,
            name: "",
            description: "",
            categoryId: null,
            imageUrl,
            format: art.format,
            featured: false,
            status: "RASCUNHO",
            publishedAt: null,
            artistId: art.artistId,
            artworkId: art.artworkId,
          },
          {
            name: art.title,
            description: art.description,
            categoryId: null,
            imageUrl,
            format: art.format,
            featured: false,
            variants: art.variants.map((v) => {
              if (!isSize(v.size) || !isMaterial(v.material)) {
                throw new Error(
                  `Variante desconhecida: ${v.size}/${v.material}`,
                );
              }
              return {
                size: v.size,
                material: v.material,
                priceCents: v.priceCents,
                active: true,
              };
            }),
          },
        );
        const { id: _draftId, ...data } = product;
        void _draftId;
        const id = await deps.repository.insertProduct(manager, data);
        await deps.recordAuditLog(manager, {
          actorId: null,
          action: "catalog.produto_criado_da_arte",
          entityType: "product",
          entityId: id,
          after: {
            name: product.name,
            artistId: art.artistId,
            artworkId: art.artworkId,
            variants: product.variants.map((v) => ({
              sku: v.sku,
              priceCents: v.priceCents,
            })),
          },
        });
      },
    },
  ];
}
