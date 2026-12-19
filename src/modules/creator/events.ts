/**
 * Eventos publicados pelo módulo creator.
 *
 * Os dados de repasse do artista (documento e chave Pix) mudaram: o destino
 * do dinheiro. Vai para o e-mail da conta, para o artista saber se não foi
 * ele (AS3). Só com a chave mascarada, como na tela e na auditoria.
 */
export interface ArtistaDadosRepasseAlteradosV1 {
  artistId: string;
  userId: string;
  name: string;
  email: string;
  pixKeyType: string;
  /** Mascarada (ex.: "***.456.789-**"). */
  pixKey: string;
}

export const ARTISTA_DADOS_REPASSE_ALTERADOS =
  "artista.dados_repasse_alterados";
