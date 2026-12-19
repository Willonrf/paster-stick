import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { listCustomerOrders } from "@/modules/ordering";
import { getDataSource } from "@/shared/db/data-source";
import { outboxEventBus, type EventHandler } from "@/shared/events";
import { makeSupportHandlers } from "./application/handlers";
import type { QueueFilter } from "./application/ports";
import { makeSupport, type OpenTicketInput } from "./application/support";
import {
  anonymizeCustomerTickets,
  purgeClosedTickets,
  typeormTicketRepository,
} from "./infra/ticket.repository";

export { supportSchemas } from "./infra/support.schema";
export {
  ALERT_DAYS,
  MESSAGE_MAX,
  MESSAGE_MIN,
  RESPONSE_DAYS,
  STATUS_LABELS,
  SUBJECT_LABELS,
  SupportError,
  TICKET_SUBJECTS,
  WITHDRAWAL_DAYS,
  formatProtocol,
  parseProtocol,
  responseDeadline,
  type TicketStatus,
  type TicketSubject,
  type Urgency,
} from "./domain/ticket";
export {
  ATENDIMENTO_ABERTO,
  ATENDIMENTO_RESPONDIDO,
  type AtendimentoAbertoV1,
  type AtendimentoRespondidoV1,
} from "./events";
export type {
  QueueFilter,
  TicketMessage,
  TicketRowView,
} from "./application/ports";
export type { OpenTicketInput, WithdrawalHint } from "./application/support";

const support = makeSupport({
  repository: typeormTicketRepository,
  orders: {
    async list(customer) {
      const orders = await listCustomerOrders(customer);
      return orders.map((o) => ({
        id: o.id,
        number: o.number,
        status: o.status,
        deliveredAt: o.deliveredAt,
      }));
    },
  },
  events: outboxEventBus,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Abre um chamado (com ou sem conta) e devolve o protocolo. */
export const openTicket = (actor: CurrentUser | null, input: OpenTicketInput) =>
  support.open(actor, input);

/** Pedidos do cliente para ligar ao chamado. */
export const listTicketOrders = (actor: CurrentUser) => support.myOrders(actor);

export const listMyTickets = (actor: CurrentUser) => support.listMine(actor);

/** Chamado do cliente sem as notas internas; null se for de outra pessoa. */
export const getMyTicket = (actor: CurrentUser, number: number) =>
  support.getMine(actor, number);

export const replyToMyTicket = (
  actor: CurrentUser,
  number: number,
  message: string,
) => support.replyAsCustomer(actor, number, message);

export const listSupportQueue = (actor: CurrentUser, filter: QueueFilter) =>
  support.queue(actor, filter);

export const getTicketForStaff = (actor: CurrentUser, number: number) =>
  support.getForStaff(actor, number);

export const countSupportQueue = (actor: CurrentUser) =>
  support.countQueue(actor);

export const assumeTicket = (actor: CurrentUser, number: number) =>
  support.assume(actor, number);

export const replyToTicket = (
  actor: CurrentUser,
  number: number,
  message: string,
) => support.reply(actor, number, message);

export const addTicketNote = (
  actor: CurrentUser,
  number: number,
  message: string,
) => support.note(actor, number, message);

export const closeTicket = (actor: CurrentUser, number: number) =>
  support.close(actor, number);

/** Handler de `usuario.anonimizado`: tira o nome e o e-mail dos chamados. */
export const supportHandlers = (): EventHandler[] =>
  makeSupportHandlers({ anonymizeCustomerTickets }) as EventHandler[];

/** Retenção: apaga os chamados encerrados há mais de 5 anos. */
export const purgeOldTickets = async () =>
  purgeClosedTickets((await getDataSource()).manager);
