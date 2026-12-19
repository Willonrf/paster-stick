import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { EventBus } from "@/shared/events";
import {
  ATENDIMENTO_ABERTO,
  ATENDIMENTO_RESPONDIDO,
  type AtendimentoAbertoV1,
  type AtendimentoRespondidoV1,
} from "../events";
import {
  MESSAGE_MAX,
  MESSAGE_MIN,
  SUBJECT_LABELS,
  SupportError,
  TICKET_SUBJECTS,
  awaitsStaff,
  nextStatus,
  urgency,
  withdrawalOpen,
  type TicketAction,
  type TicketSubject,
} from "../domain/ticket";
import type {
  CustomerOrders,
  QueueFilter,
  Ticket,
  TicketRepository,
  TicketRowView,
} from "./ports";

type RecordAuditLog = (
  manager: EntityManager,
  entry: {
    actorId: string | null;
    action: string;
    entityType: string;
    entityId: string;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  },
) => Promise<void>;

export interface OpenTicketInput {
  /** Só de quem não entrou na conta (logado, valem os da conta). */
  name?: string;
  email?: string;
  subject: string;
  orderId?: string | null;
  message: string;
}

/**
 * O que mostrar depois de abrir um chamado de arrependimento: dentro dos 7
 * dias depois da entrega, a orientação da devolução; fora, o aviso do prazo.
 */
export type WithdrawalHint = "no_prazo" | "fora_do_prazo" | "nao_entregue";

const NOT_FOUND = "Chamado não encontrado.";
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function cleanMessage(value: string) {
  const body = value.trim();
  if (body.length < MESSAGE_MIN) {
    throw new SupportError(
      `Escreva a mensagem com pelo menos ${MESSAGE_MIN} caracteres.`,
    );
  }
  if (body.length > MESSAGE_MAX) {
    throw new SupportError(
      `A mensagem pode ter até ${MESSAGE_MAX} caracteres.`,
    );
  }
  return body;
}

/**
 * Central de atendimento (L1). O cliente só vê os próprios chamados (o de
 * outra pessoa é tratado como inexistente) e nunca as notas internas; a
 * equipe (ADMIN e OPERADOR_PRODUCAO) responde, anota, assume e encerra, com
 * auditoria. O e-mail ao cliente sai pelos eventos.
 */
export function makeSupport(deps: {
  repository: TicketRepository;
  orders: CustomerOrders;
  events: EventBus;
  recordAuditLog: RecordAuditLog;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const { repository } = deps;
  const now = deps.now ?? (() => new Date());
  const withUrgency = (ticket: Ticket, at: Date): TicketRowView => ({
    ...ticket,
    urgency: urgency(ticket, at),
  });

  /** Chamado da equipe, travado, já com o próximo status validado. */
  async function staffChange(
    manager: EntityManager,
    number: number,
    action: TicketAction,
  ) {
    const ticket = await repository.findByNumber(manager, number, true);
    if (!ticket) throw new SupportError(NOT_FOUND);
    return { ticket, status: nextStatus(ticket.status, action) };
  }

  return {
    async open(actor: CurrentUser | null, input: OpenTicketInput) {
      if (!TICKET_SUBJECTS.includes(input.subject as TicketSubject)) {
        throw new SupportError("Escolha o assunto.");
      }
      const subject = input.subject as TicketSubject;
      const body = cleanMessage(input.message);
      let name: string;
      let email: string;
      if (actor) {
        name = actor.name;
        email = actor.email;
      } else {
        name = (input.name ?? "").trim();
        email = (input.email ?? "").trim().toLowerCase();
        if (name.length < 2 || name.length > 100) {
          throw new SupportError("Informe o seu nome.");
        }
        if (!EMAIL.test(email) || email.length > 254) {
          throw new SupportError("Informe um e-mail válido.");
        }
      }

      // Só um pedido do próprio cliente; quem não entrou não escolhe pedido
      let order: Awaited<ReturnType<CustomerOrders["list"]>>[number] | null =
        null;
      if (input.orderId) {
        if (!actor) throw new SupportError("Pedido não encontrado.");
        const mine = await deps.orders.list(actor);
        order = mine.find((o) => o.id === input.orderId) ?? null;
        if (!order) throw new SupportError("Pedido não encontrado.");
      }

      const at = now();
      const created = await deps.write(async (manager) => {
        const ticket = await repository.insert(manager, {
          customerId: actor?.id ?? null,
          name,
          email,
          subject,
          orderId: order?.id ?? null,
          orderNumber: order?.number ?? null,
          status: "ABERTO",
          awaitingSince: at,
        });
        await repository.addMessage(manager, ticket.id, {
          author: "CLIENTE",
          authorId: actor?.id ?? null,
          internal: false,
          body,
        });
        const payload: AtendimentoAbertoV1 = {
          ticketId: ticket.id,
          number: ticket.number,
          customerId: actor?.id ?? null,
          email,
          subject,
          subjectLabel: SUBJECT_LABELS[subject],
        };
        await deps.events.publish(manager, [
          {
            type: ATENDIMENTO_ABERTO,
            version: 1,
            aggregateId: ticket.id,
            payload,
          },
        ]);
        return ticket;
      });

      let withdrawal: WithdrawalHint | null = null;
      if (subject === "ARREPENDIMENTO" && order) {
        withdrawal =
          order.status !== "ENTREGUE"
            ? "nao_entregue"
            : withdrawalOpen(order.deliveredAt, at)
              ? "no_prazo"
              : "fora_do_prazo";
      }
      return { number: created.number, email, withdrawal };
    },

    /** Pedidos que o cliente pode ligar ao chamado. */
    async myOrders(actor: CurrentUser) {
      authorize(actor, "conta");
      return deps.orders.list(actor);
    },

    async listMine(actor: CurrentUser) {
      authorize(actor, "conta");
      const at = now();
      return (await repository.listByCustomer(await deps.read(), actor.id)).map(
        (t) => withUrgency(t, at),
      );
    },

    /** Chamado do cliente, sem as notas internas; null se for de outra pessoa. */
    async getMine(actor: CurrentUser, number: number) {
      authorize(actor, "conta");
      const manager = await deps.read();
      const ticket = await repository.findByNumber(manager, number);
      if (!ticket || ticket.customerId !== actor.id) return null;
      return {
        ...ticket,
        messages: await repository.messages(manager, ticket.id, false),
      };
    },

    async replyAsCustomer(actor: CurrentUser, number: number, message: string) {
      authorize(actor, "conta");
      const body = cleanMessage(message);
      await deps.write(async (manager) => {
        const ticket = await repository.findByNumber(manager, number, true);
        if (!ticket || ticket.customerId !== actor.id) {
          throw new SupportError(NOT_FOUND);
        }
        const status = nextStatus(ticket.status, "cliente");
        await repository.addMessage(manager, ticket.id, {
          author: "CLIENTE",
          authorId: actor.id,
          internal: false,
          body,
        });
        await repository.setStatus(manager, ticket.id, {
          status,
          // Mensagem nova depois da resposta: o prazo recomeça
          awaitingSince:
            awaitsStaff(ticket.status) && ticket.awaitingSince
              ? ticket.awaitingSince
              : now(),
          closedAt: null,
        });
      });
    },

    // ---------- Equipe (/adm/atendimento) ----------

    async queue(actor: CurrentUser, filter: QueueFilter) {
      authorize(actor, "adm");
      const at = now();
      return (await repository.queue(await deps.read(), filter)).map((t) =>
        withUrgency(t, at),
      );
    },

    async getForStaff(actor: CurrentUser, number: number) {
      authorize(actor, "adm");
      const manager = await deps.read();
      const ticket = await repository.findByNumber(manager, number);
      if (!ticket) return null;
      return {
        ...withUrgency(ticket, now()),
        messages: await repository.messages(manager, ticket.id, true),
      };
    },

    /** Painel: quantos esperam a equipe e quantos estão perto do prazo. */
    async countQueue(actor: CurrentUser) {
      authorize(actor, "adm");
      const at = now();
      const waiting = await repository.awaiting(await deps.read());
      const levels = waiting.map((t) =>
        urgency({ status: "ABERTO", awaitingSince: t.awaitingSince }, at),
      );
      return {
        aguardando: waiting.length,
        alerta: levels.filter((u) => u === "alerta").length,
        vencidos: levels.filter((u) => u === "vencido").length,
      };
    },

    async assume(actor: CurrentUser, number: number) {
      authorize(actor, "adm");
      await deps.write(async (manager) => {
        const { ticket, status } = await staffChange(
          manager,
          number,
          "assumir",
        );
        await repository.setStatus(manager, ticket.id, {
          status,
          awaitingSince: ticket.awaitingSince,
          closedAt: null,
        });
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "atendimento.assumido",
          entityType: "support_ticket",
          entityId: ticket.id,
          before: { status: ticket.status },
          after: { status },
        });
      });
    },

    /** Resposta ao cliente: vai por e-mail e para o prazo. */
    async reply(actor: CurrentUser, number: number, message: string) {
      authorize(actor, "adm");
      const body = cleanMessage(message);
      await deps.write(async (manager) => {
        const { ticket, status } = await staffChange(
          manager,
          number,
          "responder",
        );
        await repository.addMessage(manager, ticket.id, {
          author: "EQUIPE",
          authorId: actor.id,
          internal: false,
          body,
        });
        await repository.setStatus(manager, ticket.id, {
          status,
          awaitingSince: null,
          closedAt: null,
        });
        const payload: AtendimentoRespondidoV1 = {
          ticketId: ticket.id,
          number: ticket.number,
          customerId: ticket.customerId,
          name: ticket.name,
          email: ticket.email,
          message: body,
        };
        await deps.events.publish(manager, [
          {
            type: ATENDIMENTO_RESPONDIDO,
            version: 1,
            aggregateId: ticket.id,
            payload,
          },
        ]);
        // Sem o texto: a auditoria não guarda a conversa com o cliente
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "atendimento.respondido",
          entityType: "support_ticket",
          entityId: ticket.id,
          before: { status: ticket.status },
          after: { status },
        });
      });
    },

    /** Nota interna: só a equipe vê; não muda o status nem o prazo. */
    async note(actor: CurrentUser, number: number, message: string) {
      authorize(actor, "adm");
      const body = cleanMessage(message);
      await deps.write(async (manager) => {
        const ticket = await repository.findByNumber(manager, number, true);
        if (!ticket) throw new SupportError(NOT_FOUND);
        await repository.addMessage(manager, ticket.id, {
          author: "EQUIPE",
          authorId: actor.id,
          internal: true,
          body,
        });
      });
    },

    async close(actor: CurrentUser, number: number) {
      authorize(actor, "adm");
      await deps.write(async (manager) => {
        const { ticket, status } = await staffChange(
          manager,
          number,
          "encerrar",
        );
        await repository.setStatus(manager, ticket.id, {
          status,
          awaitingSince: null,
          closedAt: now(),
        });
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "atendimento.encerrado",
          entityType: "support_ticket",
          entityId: ticket.id,
          before: { status: ticket.status },
          after: { status },
        });
      });
    },
  };
}
