export const PRODUTO_PUBLICADO = "produto.publicado";
export const PRODUTO_DESPUBLICADO = "produto.despublicado";

/**
 * Produto publicado ou despublicado. Com `artworkId`, a curadoria acompanha:
 * a arte vira PUBLICADA ou DESPUBLICADA junto com o produto.
 */
export interface ProdutoPublicacaoV1 {
  productId: string;
  slug: string;
  name: string;
  artistId: string | null;
  artworkId: string | null;
}
