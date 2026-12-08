import { EntitySchema } from "typeorm";
import type { Sender } from "../domain/sender";
import {
  SHIPMENT_STATUSES,
  type LabelProvider,
  type ShipmentStatus,
} from "../domain/shipment";

export interface ShippingSettingsRow {
  id: number;
  originPostalCode: string | null;
  freeShippingMinCents: number | null;
  sender: Sender | null;
}

export const ShippingSettingsSchema = new EntitySchema<ShippingSettingsRow>({
  name: "ShippingSettings",
  tableName: "shipping_settings",
  columns: {
    id: { type: "smallint", primary: true },
    originPostalCode: {
      type: "text",
      name: "origin_postal_code",
      nullable: true,
    },
    freeShippingMinCents: {
      type: "integer",
      name: "free_shipping_min_cents",
      nullable: true,
    },
    // Remetente da etiqueta (loja): nome, CNPJ, contato e endereço
    sender: { type: "jsonb", nullable: true },
  },
  checks: [
    { name: "CHK_shipping_settings_single_row", expression: `"id" = 1` },
    {
      name: "CHK_shipping_settings_origin",
      expression: `"origin_postal_code" ~ '^[0-9]{8}$'`,
    },
    {
      name: "CHK_shipping_settings_free_min",
      expression: `"free_shipping_min_cents" > 0`,
    },
  ],
});

export interface ShipmentRow {
  id: string;
  orderId: string;
  orderNumber: number;
  provider: LabelProvider;
  providerShipmentId: string | null;
  service: string;
  status: ShipmentStatus;
  priceCents: number | null;
  labelUrl: string | null;
  trackingCode: string | null;
  lockedUntil: Date | null;
  shippedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const statusList = SHIPMENT_STATUSES.map((s) => `'${s}'`).join(", ");

export const ShipmentSchema = new EntitySchema<ShipmentRow>({
  name: "Shipment",
  tableName: "shipments",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    // Referência ao pedido só por id (módulo ordering)
    orderId: { type: "uuid", name: "order_id", unique: true },
    orderNumber: { type: "integer", name: "order_number" },
    provider: { type: "text" },
    providerShipmentId: {
      type: "text",
      name: "provider_shipment_id",
      nullable: true,
    },
    service: { type: "text" },
    status: { type: "text", default: "NO_CARRINHO" },
    priceCents: { type: "integer", name: "price_cents", nullable: true },
    labelUrl: { type: "text", name: "label_url", nullable: true },
    trackingCode: { type: "text", name: "tracking_code", nullable: true },
    // Trava da compra da etiqueta (contra compra em dobro)
    lockedUntil: { type: "timestamptz", name: "locked_until", nullable: true },
    shippedAt: { type: "timestamptz", name: "shipped_at", nullable: true },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  checks: [
    { name: "CHK_shipments_status", expression: `"status" IN (${statusList})` },
    {
      name: "CHK_shipments_provider",
      expression: `"provider" IN ('melhor_envio', 'simulado', 'manual')`,
    },
    {
      name: "CHK_shipments_sent",
      expression: `"status" <> 'ENVIADA' OR ("tracking_code" IS NOT NULL AND "shipped_at" IS NOT NULL)`,
    },
    {
      name: "CHK_shipments_price",
      expression: `"price_cents" IS NULL OR "price_cents" >= 0`,
    },
  ],
});

export const shippingSchemas = [ShippingSettingsSchema, ShipmentSchema];
