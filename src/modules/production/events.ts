/** Eventos publicados pelo módulo production (contratos versionados). */

export const IMPRESSAO_INICIADA = "impressao.iniciada";
export const IMPRESSAO_CONCLUIDA = "impressao.concluida";
export const LOTE_MONTADO = "lote.montado";

/** Lote de impressão montado: o worker gera o PDF e os arquivos de corte. */
export interface LoteMontadoV1 {
  batchId: string;
  number: number;
}

/** Um item saiu da fila para a impressora: o pedido entra EM_PRODUCAO. */
export interface ImpressaoIniciadaV1 {
  printJobId: string;
  orderId: string;
  orderNumber: number;
  actorId: string;
}

/** Um item passou pela conferência. */
export interface ImpressaoConcluidaV1 {
  printJobId: string;
  orderId: string;
  orderNumber: number;
  actorId: string;
  /** Todos os itens do pedido concluídos: pronto para envio. */
  orderCompleted: boolean;
}
