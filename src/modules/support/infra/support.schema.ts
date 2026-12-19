import { EntitySchema } from "typeorm";
import {
  TICKET_STATUSES,
  TICKET_SUBJECTS,
  type TicketStatus,
  type TicketSubject,
} from "../domain/ticket";

const list = (values: readonly string[]) =>
  values.map((v) => `'${v}'`).join(", ");

export interface TicketRow {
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

export interface TicketMessageRow {
  id: string;
  ticketId: string;
  author: "CLIENTE" | "EQUIPE";
  authorId: string | null;
  internal: boolean;
  body: string;
  createdAt: Date;
  /** Só para a chave estrangeira (cascata ao apagar o chamado). */
  ticket?: TicketRow;
}

/** Chamado da central de atendimento (L1). Protocolo = `number` (#A1001…). */
export const SupportTicketSchema = new EntitySchema<TicketRow>({
  name: "SupportTicket",
  tableName: "support_tickets",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    number: { type: "integer", generated: "increment", unique: true },
    // Conta de quem abriu; null = visitante sem conta
    customerId: { type: "text", name: "customer_id", nullable: true },
    name: { type: "text" },
    email: { type: "text" },
    subject: { type: "text" },
    // Pedido do próprio cliente (id e número, para a tela da equipe)
    orderId: { type: "uuid", name: "order_id", nullable: true },
    orderNumber: { type: "integer", name: "order_number", nullable: true },
    status: { type: "text" },
    // Desde quando espera a equipe (o prazo de 5 dias corre daqui)
    awaitingSince: {
      type: "timestamptz",
      name: "awaiting_since",
      nullable: true,
    },
    closedAt: { type: "timestamptz", name: "closed_at", nullable: true },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  checks: [
    {
      name: "CHK_support_tickets_status",
      expression: `"status" IN (${list(TICKET_STATUSES)})`,
    },
    {
      name: "CHK_support_tickets_subject",
      expression: `"subject" IN (${list(TICKET_SUBJECTS)})`,
    },
  ],
  indices: [
    { name: "IDX_support_tickets_customer", columns: ["customerId"] },
    {
      name: "IDX_support_tickets_queue",
      columns: ["status", "awaitingSince"],
    },
  ],
});

/** Mensagens do chamado: do cliente, da equipe e notas internas. */
export const SupportMessageSchema = new EntitySchema<TicketMessageRow>({
  name: "SupportMessage",
  tableName: "support_messages",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    ticketId: { type: "uuid", name: "ticket_id" },
    author: { type: "text" },
    authorId: { type: "text", name: "author_id", nullable: true },
    // Nota interna: só a equipe vê
    internal: { type: "boolean", default: false },
    body: { type: "text" },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
  },
  relations: {
    ticket: {
      type: "many-to-one",
      target: "SupportTicket",
      joinColumn: { name: "ticket_id" },
      onDelete: "CASCADE",
    },
  },
  checks: [
    {
      name: "CHK_support_messages_author",
      expression: `"author" IN ('CLIENTE', 'EQUIPE')`,
    },
  ],
  indices: [
    { name: "IDX_support_messages_ticket", columns: ["ticketId", "createdAt"] },
  ],
});

export const supportSchemas = [SupportTicketSchema, SupportMessageSchema];
