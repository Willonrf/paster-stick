import type { EntityManager } from "typeorm";
import type {
  Balance,
  LedgerEntry,
  NewEntry,
  ProductSales,
} from "../domain/ledger";

export interface Payout {
  id: string;
  artistId: string;
  amountCents: number;
  paidOn: string;
  reference: string;
  recordedBy: string;
  createdAt: Date;
}

export interface LedgerRepository {
  /** Insere ignorando o que já existe (um lançamento de cada tipo por item). */
  insertEntries(manager: EntityManager, entries: NewEntry[]): Promise<number>;
  /** Lançamentos do pedido (crédito, liberação, estorno), em ordem. */
  orderEntries(manager: EntityManager, orderId: string): Promise<LedgerEntry[]>;
  /** Serializa quem mexe nos créditos do pedido (até o fim da transação). */
  lockOrder(manager: EntityManager, orderId: string): Promise<void>;
  /** Serializa os repasses do artista (até o fim da transação). */
  lockArtist(manager: EntityManager, artistId: string): Promise<void>;
  balance(manager: EntityManager, artistId: string): Promise<Balance>;
  /** Saldo de cada artista com lançamento. */
  balances(manager: EntityManager): Promise<Map<string, Balance>>;
  /** Extrato do artista, mais recentes primeiro. */
  entries(
    manager: EntityManager,
    artistId: string,
    limit: number,
  ): Promise<LedgerEntry[]>;
  /** Unidades e comissão por adesivo (créditos não estornados). */
  salesByProduct(
    manager: EntityManager,
    artistId: string,
  ): Promise<ProductSales[]>;
  insertPayout(
    manager: EntityManager,
    payout: Omit<Payout, "createdAt">,
  ): Promise<void>;
  /** Repasses do artista, mais recentes primeiro. */
  payouts(manager: EntityManager, artistId: string): Promise<Payout[]>;
  /** Prazo de liberação do pedido (sem data até a entrega). */
  createHold(manager: EntityManager, orderId: string): Promise<void>;
  /** Entrega confirmada: libera em `releaseAt` (a primeira entrega vale). */
  scheduleRelease(
    manager: EntityManager,
    orderId: string,
    releaseAt: Date,
  ): Promise<void>;
  /** Pedidos com prazo vencido, travados (SKIP LOCKED) para liberar. */
  dueHolds(manager: EntityManager, now: Date, limit: number): Promise<string[]>;
  markReleased(
    manager: EntityManager,
    orderId: string,
    at: Date,
  ): Promise<void>;
}

export type RecordAuditLog = (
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
