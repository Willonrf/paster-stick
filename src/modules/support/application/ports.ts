import type { EntityManager } from "typeorm";
import type { CurrentUser } from "@/modules/identity";
import type { TicketStatus, TicketSubject, Urgency } from "../domain/ticket";

export interface Ticket {
  id: string;
  number: number;
  customerId: string | null;
  name: string;
  email: string;
  subject: TicketSubject;
  orderId: string | null;
  orderNumber: number | null;
  status: TicketStatus;
  awaitingSince: Date | null;
  closedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketMessage {
  id: string;
  author: "CLIENTE" | "EQUIPE";
  internal: boolean;
  body: string;
  createdAt: Date;
}

/** Linha da fila da equipe e da lista do cliente. */
export interface TicketRowView extends Ticket {
  urgency: Urgency | null;
}

export type QueueFilter = "aguardando" | "respondidos" | "encerrados";

export interface TicketRepository {
  insert(
    manager: EntityManager,
    ticket: Omit<
      Ticket,
      "id" | "number" | "closedAt" | "createdAt" | "updatedAt"
    >,
  ): Promise<{ id: string; number: number }>;
  addMessage(
    manager: EntityManager,
    ticketId: string,
    message: {
      author: "CLIENTE" | "EQUIPE";
      authorId: string | null;
      internal: boolean;
      body: string;
    },
  ): Promise<void>;
  /** Com `lock`, trava a linha até o fim da transação. */
  findByNumber(
    manager: EntityManager,
    number: number,
    lock?: boolean,
  ): Promise<Ticket | null>;
  messages(
    manager: EntityManager,
    ticketId: string,
    includeInternal: boolean,
  ): Promise<TicketMessage[]>;
  setStatus(
    manager: EntityManager,
    id: string,
    change: {
      status: TicketStatus;
      awaitingSince: Date | null;
      closedAt: Date | null;
    },
  ): Promise<void>;
  listByCustomer(manager: EntityManager, customerId: string): Promise<Ticket[]>;
  /** Aguardando: o mais antigo primeiro (prazo); os outros, o mais recente. */
  queue(manager: EntityManager, filter: QueueFilter): Promise<Ticket[]>;
  /** Chamados esperando a equipe, com a data de início da espera. */
  awaiting(manager: EntityManager): Promise<{ awaitingSince: Date }[]>;
}

/** Pedidos do cliente, do módulo ordering (só id, número, status e entrega). */
export interface CustomerOrders {
  /** Pela API do ordering, com a sessão do próprio cliente. */
  list(customer: CurrentUser): Promise<
    {
      id: string;
      number: number;
      status: string;
      deliveredAt: Date | null;
    }[]
  >;
}
