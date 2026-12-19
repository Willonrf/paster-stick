import type { EntityManager } from "typeorm";
import type {
  QueueFilter,
  Ticket,
  TicketRepository,
} from "../application/ports";
import { SupportMessageSchema, SupportTicketSchema } from "./support.schema";

const tickets = (manager: EntityManager) =>
  manager.getRepository(SupportTicketSchema);

const QUEUE: Record<QueueFilter, string[]> = {
  aguardando: ["ABERTO", "EM_ATENDIMENTO"],
  respondidos: ["RESPONDIDO"],
  encerrados: ["ENCERRADO"],
};

/** Até onde as listas vão: a fila é pequena e o resto fica nos filtros. */
const LIST_LIMIT = 200;

export const typeormTicketRepository: TicketRepository = {
  async insert(manager, ticket) {
    const saved = await tickets(manager).save({ ...ticket, closedAt: null });
    return { id: saved.id, number: saved.number };
  },

  async addMessage(manager, ticketId, message) {
    await manager.getRepository(SupportMessageSchema).insert({
      ticketId,
      ...message,
    });
  },

  async findByNumber(manager, number, lock = false) {
    if (!Number.isSafeInteger(number) || number < 1) return null;
    const query = tickets(manager)
      .createQueryBuilder("t")
      .where("t.number = :number", { number });
    if (lock) query.setLock("pessimistic_write");
    return ((await query.getOne()) as Ticket | null) ?? null;
  },

  async messages(manager, ticketId, includeInternal) {
    const rows = await manager.getRepository(SupportMessageSchema).find({
      where: includeInternal ? { ticketId } : { ticketId, internal: false },
      order: { createdAt: "ASC" },
    });
    return rows.map((m) => ({
      id: m.id,
      author: m.author,
      internal: m.internal,
      body: m.body,
      createdAt: m.createdAt,
    }));
  },

  async setStatus(manager, id, change) {
    await tickets(manager).update(id, change);
  },

  async listByCustomer(manager, customerId) {
    return tickets(manager).find({
      where: { customerId },
      order: { createdAt: "DESC" },
      take: LIST_LIMIT,
    });
  },

  async queue(manager, filter) {
    const query = tickets(manager)
      .createQueryBuilder("t")
      .where("t.status IN (:...statuses)", { statuses: QUEUE[filter] })
      .take(LIST_LIMIT);
    if (filter === "aguardando") query.orderBy("t.awaitingSince", "ASC");
    else query.orderBy("t.updatedAt", "DESC");
    return query.getMany();
  },

  async awaiting(manager) {
    const rows: { awaiting_since: Date }[] = await manager.query(
      `SELECT awaiting_since FROM support_tickets
        WHERE status IN ('ABERTO', 'EM_ATENDIMENTO') AND awaiting_since IS NOT NULL`,
    );
    return rows.map((r) => ({ awaitingSince: r.awaiting_since }));
  },
};

/**
 * LGPD: a conta foi excluída. Os chamados ficam (registro da reclamação do
 * consumidor), sem o nome e com o e-mail que ficou no lugar.
 */
export async function anonymizeCustomerTickets(
  manager: EntityManager,
  customerId: string,
  anonymizedEmail: string,
) {
  await manager.query(
    `UPDATE support_tickets SET name = 'Conta excluída', email = $2, updated_at = now()
      WHERE customer_id = $1`,
    [customerId, anonymizedEmail],
  );
}

/** Chamados encerrados ficam 5 anos (CDC, art. 27); depois, apagados. */
export const TICKET_RETENTION_YEARS = 5;

export async function purgeClosedTickets(
  manager: EntityManager,
  years = TICKET_RETENTION_YEARS,
): Promise<number> {
  const [, affected] = (await manager.query(
    `DELETE FROM support_tickets
      WHERE status = 'ENCERRADO' AND closed_at < now() - make_interval(years => $1)`,
    [years],
  )) as [unknown, number];
  return affected;
}
