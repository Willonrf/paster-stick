import { EntitySchema } from "typeorm";
import { ENTRY_TYPES, type EntryType } from "../domain/ledger";

export interface LedgerEntryRow {
  id: string;
  artistId: string;
  type: EntryType;
  pendingCents: number;
  availableCents: number;
  orderId: string | null;
  orderNumber: number | null;
  itemPosition: number | null;
  productId: string | null;
  productName: string | null;
  quantity: number | null;
  payoutId: string | null;
  description: string;
  createdAt: Date;
}

export interface PayoutRow {
  id: string;
  artistId: string;
  amountCents: number;
  paidOn: string;
  reference: string;
  recordedBy: string;
  createdAt: Date;
}

export interface CommissionHoldRow {
  orderId: string;
  releaseAt: Date | null;
  releasedAt: Date | null;
  createdAt: Date;
}

const typeList = ENTRY_TYPES.map((t) => `'${t}'`).join(", ");

/** Extrato do artista (somente INSERT: trigger na migração). */
export const LedgerEntrySchema = new EntitySchema<LedgerEntryRow>({
  name: "LedgerEntry",
  tableName: "ledger_entries",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    // Conta do artista (users.id), só por id
    artistId: { type: "uuid", name: "artist_id" },
    type: { type: "text" },
    pendingCents: { type: "integer", name: "pending_cents" },
    availableCents: { type: "integer", name: "available_cents" },
    orderId: { type: "uuid", name: "order_id", nullable: true },
    orderNumber: { type: "integer", name: "order_number", nullable: true },
    itemPosition: { type: "smallint", name: "item_position", nullable: true },
    // Snapshot do item vendido (créditos), base das vendas por adesivo
    productId: { type: "uuid", name: "product_id", nullable: true },
    productName: { type: "text", name: "product_name", nullable: true },
    quantity: { type: "integer", nullable: true },
    payoutId: { type: "uuid", name: "payout_id", nullable: true },
    description: { type: "text" },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
  },
  checks: [
    { name: "CHK_ledger_entries_type", expression: `"type" IN (${typeList})` },
  ],
  indices: [
    { name: "IDX_ledger_entries_artist", columns: ["artistId", "createdAt"] },
    // Reentrega do evento não duplica: um lançamento de cada tipo por item
    {
      name: "UQ_ledger_entries_item",
      columns: ["orderId", "itemPosition", "type"],
      unique: true,
    },
  ],
});

/** Repasse por Pix manual (N3), registrado pela equipe. Somente INSERT. */
export const PayoutSchema = new EntitySchema<PayoutRow>({
  name: "Payout",
  tableName: "payouts",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    artistId: { type: "uuid", name: "artist_id" },
    amountCents: { type: "integer", name: "amount_cents" },
    paidOn: { type: "date", name: "paid_on" },
    reference: { type: "text" },
    recordedBy: { type: "uuid", name: "recorded_by" },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
  },
  checks: [{ name: "CHK_payouts_amount", expression: `"amount_cents" > 0` }],
  indices: [{ name: "IDX_payouts_artist", columns: ["artistId", "paidOn"] }],
});

/**
 * Prazo de liberação dos créditos de cada pedido com artista: nasce no
 * faturamento; a entrega marca `release_at` e o job libera depois dele.
 */
export const CommissionHoldSchema = new EntitySchema<CommissionHoldRow>({
  name: "CommissionHold",
  tableName: "commission_holds",
  columns: {
    orderId: { type: "uuid", primary: true, name: "order_id" },
    releaseAt: { type: "timestamptz", name: "release_at", nullable: true },
    releasedAt: { type: "timestamptz", name: "released_at", nullable: true },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
  },
  indices: [
    {
      name: "IDX_commission_holds_due",
      columns: ["releaseAt"],
      where: `"released_at" IS NULL`,
    },
  ],
});

export const payoutSchemas = [
  LedgerEntrySchema,
  PayoutSchema,
  CommissionHoldSchema,
];
