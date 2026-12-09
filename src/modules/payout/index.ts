import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import type { EventHandler } from "@/shared/events";
import { makePayout } from "./application/payout";
import type { PayoutInput } from "./domain/ledger";
import { typeormLedgerRepository } from "./infra/ledger.repository";

export { payoutSchemas } from "./infra/payout.schema";
export { PayoutError } from "./domain/errors";
export {
  EMPTY_BALANCE,
  ENTRY_TYPE_LABELS,
  MIN_PAYOUT_CENTS,
  RELEASE_AFTER_DAYS,
  brasiliaToday,
  type Balance,
  type EntryType,
  type LedgerEntry,
  type PayoutInput,
  type ProductSales,
} from "./domain/ledger";
export { LEDGER_PAGE_SIZE } from "./application/payout";
export type { Payout } from "./application/ports";

const payout = makePayout({
  repository: typeormLedgerRepository,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/**
 * Handlers do `pedido.faturado` (crédito pendente), `pedido.status_alterado`
 * (entrega e reembolso) e `pedido.cancelado` (estorno).
 */
export const payoutHandlers = (): EventHandler[] => payout.handlers;

/** Job do worker: libera os créditos com o prazo de arrependimento vencido. */
export const releaseDueCommissions = () => payout.releaseDue();

/** Saldo de cada artista com lançamento (lista do /adm/artistas). */
export const getArtistBalances = (actor: CurrentUser) => payout.balances(actor);

/** Saldo, extrato e repasses de um artista (/adm/artistas/[id]). */
export const getArtistStatement = (actor: CurrentUser, artistId: string) =>
  payout.statement(actor, artistId);

/** Vendas por adesivo, saldo, extrato e repasses do artista logado. */
export const getMyArtistStatement = (actor: CurrentUser) => payout.mine(actor);

/** Registra o Pix pago ao artista (até o saldo disponível, mínimo R$ 50). */
export const registerArtistPayout = (
  actor: CurrentUser,
  artistId: string,
  input: PayoutInput,
) => payout.registerPayout(actor, artistId, input);
