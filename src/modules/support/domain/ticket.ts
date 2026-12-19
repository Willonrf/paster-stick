/**
 * Chamados da central de atendimento (L1). Domínio puro: assunto, status,
 * prazo de resposta (Decreto 7.962/2013, art. 4º, V: 5 dias) e a janela do
 * arrependimento (CDC, art. 49: 7 dias depois do recebimento).
 */

export const TICKET_SUBJECTS = [
  "DUVIDA",
  "PEDIDO",
  "TROCA_DEFEITO",
  "ARREPENDIMENTO",
  "ARTISTA",
  "OUTRO",
] as const;
export type TicketSubject = (typeof TICKET_SUBJECTS)[number];

export const SUBJECT_LABELS: Record<TicketSubject, string> = {
  DUVIDA: "Dúvida",
  PEDIDO: "Meu pedido",
  TROCA_DEFEITO: "Troca ou defeito",
  ARREPENDIMENTO: "Arrependimento (7 dias)",
  ARTISTA: "Sou artista",
  OUTRO: "Outro assunto",
};

export const TICKET_STATUSES = [
  "ABERTO",
  "EM_ATENDIMENTO",
  "RESPONDIDO",
  "ENCERRADO",
] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];

export const STATUS_LABELS: Record<TicketStatus, string> = {
  ABERTO: "Aberto",
  EM_ATENDIMENTO: "Em atendimento",
  RESPONDIDO: "Respondido",
  ENCERRADO: "Encerrado",
};

export class SupportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SupportError";
  }
}

/** O que muda o status: a equipe assume, responde ou encerra; o cliente escreve. */
export type TicketAction = "assumir" | "responder" | "encerrar" | "cliente";

/**
 * Próximo status. Responder deixa RESPONDIDO (o prazo para); a mensagem nova
 * do cliente reabre a espera (ABERTO); encerrado não volta: o cliente abre
 * outro chamado.
 */
export function nextStatus(
  current: TicketStatus,
  action: TicketAction,
): TicketStatus {
  if (current === "ENCERRADO") {
    throw new SupportError(
      "Este chamado está encerrado. Abra um novo para continuar.",
    );
  }
  switch (action) {
    case "assumir":
      if (current !== "ABERTO") {
        throw new SupportError("Só um chamado aberto pode ser assumido.");
      }
      return "EM_ATENDIMENTO";
    case "responder":
      return "RESPONDIDO";
    case "encerrar":
      return "ENCERRADO";
    case "cliente":
      return current === "RESPONDIDO" ? "ABERTO" : current;
  }
}

/** Aguardando a equipe: o prazo corre. */
export const awaitsStaff = (status: TicketStatus) =>
  status === "ABERTO" || status === "EM_ATENDIMENTO";

/** Prazo do decreto e o aviso um dia antes. */
export const RESPONSE_DAYS = 5;
export const ALERT_DAYS = 4;
const DAY_MS = 24 * 60 * 60 * 1000;

export type Urgency = "no_prazo" | "alerta" | "vencido";

/** Quanto falta: null se o chamado não espera a equipe. */
export function urgency(
  ticket: { status: TicketStatus; awaitingSince: Date | null },
  now: Date,
): Urgency | null {
  if (!awaitsStaff(ticket.status) || !ticket.awaitingSince) return null;
  const waited = now.getTime() - ticket.awaitingSince.getTime();
  if (waited >= RESPONSE_DAYS * DAY_MS) return "vencido";
  if (waited >= ALERT_DAYS * DAY_MS) return "alerta";
  return "no_prazo";
}

export const responseDeadline = (awaitingSince: Date) =>
  new Date(awaitingSince.getTime() + RESPONSE_DAYS * DAY_MS);

/** Arrependimento: até 7 dias depois do recebimento (CDC, art. 49). */
export const WITHDRAWAL_DAYS = 7;

export function withdrawalOpen(deliveredAt: Date | null, now: Date): boolean {
  if (!deliveredAt) return false;
  return now.getTime() - deliveredAt.getTime() <= WITHDRAWAL_DAYS * DAY_MS;
}

/** Protocolo mostrado ao cliente: "#A1001". */
export const formatProtocol = (number: number) => `#A${number}`;

/** Aceita "#A1001", "A1001" ou "1001". */
export function parseProtocol(value: string): number | null {
  const match = /^#?a?(\d{1,9})$/i.exec(value.trim());
  return match ? Number(match[1]) : null;
}

export const MESSAGE_MIN = 10;
export const MESSAGE_MAX = 5000;
