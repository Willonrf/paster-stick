import { randomUUID } from "node:crypto";
import type { EntityManager } from "typeorm";
import {
  authorize,
  requireRecentLogin,
  type CurrentUser,
} from "@/modules/identity";
import type { EventHandler } from "@/shared/events";
import {
  creditsForOrder,
  parsePayout,
  payoutEntry,
  releaseDate,
  releaseEntries,
  reversalEntries,
  type InvoicedItem,
  type PayoutInput,
} from "../domain/ledger";
import type { LedgerRepository, RecordAuditLog } from "./ports";

/** Payload de `pedido.faturado` v1/v2 (publicado pelo ordering). */
interface PedidoFaturado {
  orderId: string;
  number: number;
  items: InvoicedItem[];
}

/** Payload de `pedido.status_alterado` v1 (só o que o payout usa). */
interface PedidoStatusAlterado {
  orderId: string;
  to: string;
}

/** Payload de `pedido.cancelado` v1 (só o que o payout usa). */
interface PedidoCancelado {
  orderId: string;
}

/** Quantos lançamentos o extrato do /adm mostra. */
export const LEDGER_PAGE_SIZE = 200;

/** Pedidos liberados por rodada do job. */
const RELEASE_BATCH = 50;

const supported = (type: string, version: number, accepted: number[]) => {
  if (!accepted.includes(version)) {
    throw new Error(`${type} v${version} não suportado`);
  }
};

export function makePayout(deps: {
  repository: LedgerRepository;
  recordAuditLog: RecordAuditLog;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const { repository, read, write } = deps;
  const now = deps.now ?? (() => new Date());

  async function reverse(
    manager: EntityManager,
    orderId: string,
    why: "cancelado" | "reembolsado",
  ) {
    await repository.lockOrder(manager, orderId);
    const entries = await repository.orderEntries(manager, orderId);
    await repository.insertEntries(manager, reversalEntries(entries, why));
  }

  const handlers: EventHandler[] = [
    {
      // Comissão de cada item com artista (N2), pendente até o fim do prazo
      name: "payout.credita_comissao",
      eventType: "pedido.faturado",
      async handle(event, manager) {
        supported(event.type, event.version, [1, 2]);
        const credits = creditsForOrder(event.payload as PedidoFaturado);
        if (credits.length === 0) return;
        const { orderId } = event.payload as PedidoFaturado;
        await repository.lockOrder(manager, orderId);
        await repository.insertEntries(manager, credits);
        await repository.createHold(manager, orderId);
      },
    },
    {
      // Entregue: o prazo de arrependimento começa; reembolso fora: estorno
      name: "payout.acompanha_pedido",
      eventType: "pedido.status_alterado",
      async handle(event, manager) {
        supported(event.type, event.version, [1]);
        const { orderId, to } = event.payload as PedidoStatusAlterado;
        if (to === "ENTREGUE") {
          await repository.scheduleRelease(
            manager,
            orderId,
            releaseDate(new Date(event.occurredAt)),
          );
        } else if (to === "REEMBOLSADO") {
          await reverse(manager, orderId, "reembolsado");
        }
      },
    },
    {
      // Saga do cancelamento: estorna a comissão do pedido
      name: "payout.estorna_cancelamento",
      eventType: "pedido.cancelado",
      async handle(event, manager) {
        supported(event.type, event.version, [1]);
        await reverse(
          manager,
          (event.payload as PedidoCancelado).orderId,
          "cancelado",
        );
      },
    },
  ];

  return {
    handlers,

    /**
     * Job do worker: libera os créditos dos pedidos com o prazo vencido.
     * Devolve quantos pedidos foram liberados.
     */
    async releaseDue(): Promise<number> {
      return write(async (manager) => {
        const at = now();
        const orderIds = await repository.dueHolds(manager, at, RELEASE_BATCH);
        for (const orderId of orderIds) {
          await repository.lockOrder(manager, orderId);
          const entries = await repository.orderEntries(manager, orderId);
          await repository.insertEntries(manager, releaseEntries(entries));
          await repository.markReleased(manager, orderId, at);
        }
        return orderIds.length;
      });
    },

    /** Saldo de cada artista (lista do /adm/artistas). Só ADMIN. */
    async balances(actor: CurrentUser) {
      authorize(actor, ["ADMIN"]);
      return repository.balances(await read());
    },

    /** Saldo, extrato e repasses de um artista. Só ADMIN. */
    async statement(actor: CurrentUser, artistId: string) {
      authorize(actor, ["ADMIN"]);
      const manager = await read();
      const [balance, entries, payouts] = await Promise.all([
        repository.balance(manager, artistId),
        repository.entries(manager, artistId, LEDGER_PAGE_SIZE),
        repository.payouts(manager, artistId),
      ]);
      return { balance, entries, payouts };
    },

    /**
     * Vendas, saldo, extrato e repasses do próprio artista (/creatorzone).
     * Cada artista só vê o que é dele: a conta é a da sessão.
     */
    async mine(actor: CurrentUser) {
      authorize(actor, "creatorzone");
      const manager = await read();
      const [balance, sales, entries, payouts] = await Promise.all([
        repository.balance(manager, actor.id),
        repository.salesByProduct(manager, actor.id),
        repository.entries(manager, actor.id, LEDGER_PAGE_SIZE),
        repository.payouts(manager, actor.id),
      ]);
      return { balance, sales, entries, payouts };
    },

    /**
     * Registra o Pix já pago ao artista (N3): até o saldo disponível, a
     * partir de R$ 50. Os repasses do artista são serializados, então dois
     * registros simultâneos não passam do saldo.
     */
    async registerPayout(
      actor: CurrentUser,
      artistId: string,
      input: PayoutInput,
    ): Promise<string> {
      authorize(actor, ["ADMIN"]);
      requireRecentLogin(actor, now());
      return write(async (manager) => {
        await repository.lockArtist(manager, artistId);
        const balance = await repository.balance(manager, artistId);
        const payout = parsePayout(input, balance.availableCents, now());
        const id = randomUUID();
        await repository.insertPayout(manager, {
          id,
          artistId,
          ...payout,
          recordedBy: actor.id,
        });
        await repository.insertEntries(manager, [
          payoutEntry(artistId, id, payout),
        ]);
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "payout.repasse_registrado",
          entityType: "artist",
          entityId: artistId,
          before: { availableCents: balance.availableCents },
          after: { payoutId: id, ...payout },
        });
        return id;
      });
    },
  };
}
