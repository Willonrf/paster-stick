/**
 * Eventos publicados pelo módulo support (L1). O e-mail ao cliente sai pelo
 * notification, como manda a regra das notificações.
 */

/**
 * Chamado aberto: o cliente recebe o protocolo por e-mail. Não leva a
 * mensagem nem o nome digitados: quem abre sem conta escolhe o e-mail de
 * destino, e o formulário não pode virar um jeito de mandar texto qualquer
 * para qualquer endereço.
 */
export interface AtendimentoAbertoV1 {
  ticketId: string;
  /** Número do protocolo (#A1001 = 1001). */
  number: number;
  customerId: string | null;
  email: string;
  subject: string;
  /** Como o assunto aparece para o cliente ("Troca ou defeito"). */
  subjectLabel: string;
}

export const ATENDIMENTO_ABERTO = "atendimento.aberto";

/** A equipe respondeu: a resposta vai por e-mail, com o protocolo. */
export interface AtendimentoRespondidoV1 {
  ticketId: string;
  number: number;
  customerId: string | null;
  name: string;
  email: string;
  /** Texto da resposta da equipe. */
  message: string;
}

export const ATENDIMENTO_RESPONDIDO = "atendimento.respondido";
