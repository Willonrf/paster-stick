/** Eventos publicados pelo módulo curation (contratos versionados). */
export const ARTE_ENVIADA = "arte.enviada";
export const ARTE_STATUS_ALTERADO = "arte.status_alterado";

/** Arte enviada ou reenviada após ajustes: a equipe é avisada. */
export interface ArteEnviadaV1 {
  artworkId: string;
  artistId: string;
  artistName: string;
  title: string;
  format: string;
  /** 1 no primeiro envio; 2, 3… nos reenvios após ajustes. */
  submission: number;
}

/** Toda mudança de status: o artista recebe o e-mail com o comentário. */
export interface ArteStatusAlteradoV1 {
  artworkId: string;
  artistId: string;
  email: string;
  name: string;
  title: string;
  from: string | null;
  to: string;
  comment: string | null;
}

export const ARTE_APROVADA = "arte.aprovada";

/**
 * Arte aprovada com as variantes e os preços definidos pela curadoria:
 * o catálogo cria o produto em rascunho ligado ao artista.
 */
export interface ArteAprovadaV1 {
  artworkId: string;
  artistId: string;
  title: string;
  description: string;
  format: string;
  /** Arquivo aprovado (último envio). */
  fileKey: string;
  variants: { size: string; material: string; priceCents: number }[];
}

export const ARTE_DA_CASA_ENVIADA = "arte.da_casa_enviada";

/**
 * Arte da casa (produto sem artista) enviada pelo ADMIN: só o worker
 * reage, gerando os derivados (não há curadoria nem e-mail).
 */
export interface ArteDaCasaEnviadaV1 {
  artworkId: string;
  submission: number;
}
