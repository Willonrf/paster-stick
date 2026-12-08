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
