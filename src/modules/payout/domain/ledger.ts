import { percentOf, type Cents } from "@/shared/money";
import { PayoutError } from "./errors";

/**
 * Extrato do artista: livro-razão somente de inserção. Cada lançamento diz
 * quanto mexe no saldo pendente e no disponível (com sinal); o saldo é a
 * soma, nunca um valor editado.
 *
 * - CREDITO_PENDENTE: comissão do item faturado (+pendente)
 * - DISPONIVEL: fim do prazo de arrependimento (−pendente, +disponível)
 * - ESTORNO: pedido cancelado ou reembolsado (− de onde o crédito estiver)
 * - REPASSE: Pix pago ao artista (−disponível)
 */
export const ENTRY_TYPES = [
  "CREDITO_PENDENTE",
  "DISPONIVEL",
  "ESTORNO",
  "REPASSE",
] as const;
export type EntryType = (typeof ENTRY_TYPES)[number];

export const ENTRY_TYPE_LABELS: Record<EntryType, string> = {
  CREDITO_PENDENTE: "Venda (pendente)",
  DISPONIVEL: "Liberado",
  ESTORNO: "Estorno",
  REPASSE: "Repasse",
};

export interface LedgerEntry {
  id: string;
  artistId: string;
  type: EntryType;
  pendingCents: Cents;
  availableCents: Cents;
  /** Venda de origem (créditos, liberações e estornos). */
  orderId: string | null;
  orderNumber: number | null;
  itemPosition: number | null;
  /** Adesivo vendido e quantidade (só nos créditos: base de "Vendas"). */
  productId: string | null;
  productName: string | null;
  quantity: number | null;
  /** Repasse de origem (lançamentos REPASSE). */
  payoutId: string | null;
  description: string;
  createdAt: Date;
}

export type NewEntry = Omit<LedgerEntry, "id" | "createdAt">;

export interface Balance {
  /** Vendas ainda no prazo de arrependimento/entrega. */
  pendingCents: Cents;
  /** Pode ser repassado. */
  availableCents: Cents;
  /** Total já repassado. */
  paidCents: Cents;
}

export const EMPTY_BALANCE: Balance = {
  pendingCents: 0,
  availableCents: 0,
  paidCents: 0,
};

export function balanceOf(
  entries: readonly Pick<
    LedgerEntry,
    "type" | "pendingCents" | "availableCents"
  >[],
): Balance {
  const balance = { ...EMPTY_BALANCE };
  for (const entry of entries) {
    balance.pendingCents += entry.pendingCents;
    balance.availableCents += entry.availableCents;
    if (entry.type === "REPASSE") balance.paidCents -= entry.availableCents;
  }
  return balance;
}

/** Vendas de um adesivo (créditos não estornados). */
export interface ProductSales {
  productId: string;
  productName: string;
  units: number;
  commissionCents: Cents;
}

/**
 * O crédito fica pendente até o fim do prazo de arrependimento (CDC art. 49:
 * 7 dias depois da entrega); só então pode ser repassado.
 */
export const RELEASE_AFTER_DAYS = 7;

export const releaseDate = (deliveredAt: Date) =>
  new Date(deliveredAt.getTime() + RELEASE_AFTER_DAYS * 86_400_000);

/** Item do `pedido.faturado` (snapshot da venda, comissão N2). */
export interface InvoicedItem {
  productId: string;
  productName: string;
  quantity: number;
  /** Valor líquido do item (base da comissão). */
  totalCents: Cents;
  artistId: string | null;
  commissionBps: number | null;
}

/** Um CREDITO_PENDENTE por item com artista (produtos da casa não geram). */
export function creditsForOrder(order: {
  orderId: string;
  number: number;
  items: readonly InvoicedItem[];
}): NewEntry[] {
  const credits: NewEntry[] = [];
  order.items.forEach((item, position) => {
    if (!item.artistId || item.commissionBps === null) return;
    const amount = percentOf(item.totalCents, item.commissionBps);
    if (amount <= 0) return;
    credits.push({
      artistId: item.artistId,
      type: "CREDITO_PENDENTE",
      pendingCents: amount,
      availableCents: 0,
      orderId: order.orderId,
      orderNumber: order.number,
      itemPosition: position,
      productId: item.productId,
      productName: item.productName,
      quantity: item.quantity,
      payoutId: null,
      description: `Pedido #${order.number} · ${item.productName} × ${item.quantity}`,
    });
  });
  return credits;
}

/** Créditos de cada item do pedido, com o que já aconteceu com eles. */
function itemsOf(entries: readonly LedgerEntry[]) {
  const items = new Map<
    number,
    { credit: LedgerEntry; released: boolean; reversed: boolean }
  >();
  for (const entry of entries) {
    if (entry.type === "CREDITO_PENDENTE" && entry.itemPosition !== null) {
      items.set(entry.itemPosition, {
        credit: entry,
        released: false,
        reversed: false,
      });
    }
  }
  for (const entry of entries) {
    const item =
      entry.itemPosition === null ? undefined : items.get(entry.itemPosition);
    if (!item) continue;
    if (entry.type === "DISPONIVEL") item.released = true;
    if (entry.type === "ESTORNO") item.reversed = true;
  }
  return [...items.values()];
}

const derived = (
  credit: LedgerEntry,
  type: EntryType,
  pendingCents: Cents,
  availableCents: Cents,
  description: string,
): NewEntry => ({
  artistId: credit.artistId,
  type,
  pendingCents,
  availableCents,
  orderId: credit.orderId,
  orderNumber: credit.orderNumber,
  itemPosition: credit.itemPosition,
  productId: null,
  productName: null,
  quantity: null,
  payoutId: null,
  description,
});

/** Fim do prazo: os créditos ainda pendentes (e não estornados) liberam. */
export function releaseEntries(orderEntries: readonly LedgerEntry[]) {
  return itemsOf(orderEntries)
    .filter((item) => !item.released && !item.reversed)
    .map(({ credit }) =>
      derived(
        credit,
        "DISPONIVEL",
        -credit.pendingCents,
        credit.pendingCents,
        `Pedido #${credit.orderNumber}: prazo de arrependimento encerrado`,
      ),
    );
}

/**
 * Pedido cancelado ou reembolsado: estorna cada crédito uma vez, de onde ele
 * estiver. Estorno de crédito já liberado pode deixar o disponível negativo
 * (o artista já recebeu): o próximo repasse desconta.
 */
export function reversalEntries(
  orderEntries: readonly LedgerEntry[],
  why: "cancelado" | "reembolsado",
) {
  return itemsOf(orderEntries)
    .filter((item) => !item.reversed)
    .map(({ credit, released }) =>
      derived(
        credit,
        "ESTORNO",
        released ? 0 : -credit.pendingCents,
        released ? -credit.pendingCents : 0,
        `Pedido #${credit.orderNumber} ${why}`,
      ),
    );
}

/** N3: repasse mensal por Pix manual, a partir de R$ 50. */
export const MIN_PAYOUT_CENTS = 5_000;

export interface PayoutInput {
  amountCents: number;
  /** Dia do Pix (AAAA-MM-DD, horário de Brasília). */
  paidOn: string;
  /** Identificador do Pix (E2E) ou outra referência do comprovante. */
  reference: string;
}

export interface ValidPayout {
  amountCents: Cents;
  paidOn: string;
  reference: string;
}

/** Dia de hoje em Brasília (sem horário de verão desde 2019). */
export const brasiliaToday = (now: Date) =>
  new Date(now.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);

export function parsePayout(
  input: PayoutInput,
  availableCents: Cents,
  now: Date,
): ValidPayout {
  const { amountCents } = input;
  if (!Number.isInteger(amountCents) || amountCents < MIN_PAYOUT_CENTS) {
    throw new PayoutError("O repasse mínimo é de R$ 50,00.");
  }
  if (amountCents > availableCents) {
    throw new PayoutError("O valor é maior que o saldo disponível.");
  }
  const paidOn = input.paidOn.trim();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(paidOn)
    ? new Date(`${paidOn}T12:00:00Z`)
    : null;
  if (!day || day.toISOString().slice(0, 10) !== paidOn) {
    throw new PayoutError("Informe a data do Pix.");
  }
  if (paidOn > brasiliaToday(now)) {
    throw new PayoutError("A data do Pix não pode estar no futuro.");
  }
  const reference = input.reference.trim().replace(/\s+/g, " ");
  if (reference.length < 3 || reference.length > 120) {
    throw new PayoutError(
      "Informe o identificador do Pix (de 3 a 120 caracteres).",
    );
  }
  return { amountCents, paidOn, reference };
}

export function payoutEntry(
  artistId: string,
  payoutId: string,
  payout: ValidPayout,
): NewEntry {
  return {
    artistId,
    type: "REPASSE",
    pendingCents: 0,
    availableCents: -payout.amountCents,
    orderId: null,
    orderNumber: null,
    itemPosition: null,
    productId: null,
    productName: null,
    quantity: null,
    payoutId,
    description: `Repasse por Pix (${payout.reference})`,
  };
}
