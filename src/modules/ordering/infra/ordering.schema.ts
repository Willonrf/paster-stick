import { EntitySchema } from "typeorm";
import type { PaymentMethod, ShippingAddress } from "../domain/order";
import { ORDER_STATUSES, type OrderStatus } from "../domain/status";

export interface OrderRow {
  id: string;
  number: number;
  customerId: string;
  customerEmail: string;
  customerName: string;
  status: OrderStatus;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  totalCents: number;
  couponCode: string | null;
  shippingService: string;
  shippingDays: number;
  shippingAddress: ShippingAddress;
  buyerDocumentEnc: string | null;
  buyerPhone: string | null;
  paymentMethod: PaymentMethod;
  paymentId: string | null;
  checkoutKey: string | null;
  expiresAt: Date;
  paidAt: Date | null;
  invoiceNumber: string | null;
  invoiceKey: string | null;
  invoicedAt: Date | null;
  trackingCode: string | null;
  createdAt: Date;
  updatedAt: Date;
  version: number;
}

export interface OrderItemRow {
  id: string;
  orderId: string;
  position: number;
  sku: string;
  productId: string;
  productName: string;
  format: string;
  size: string;
  material: string;
  unitPriceCents: number;
  quantity: number;
  discountCents: number;
  totalCents: number;
  artistId: string | null;
  commissionBps: number | null;
}

export interface OrderStatusHistoryRow {
  id: string;
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  actorId: string | null;
  reason: string | null;
  at: Date;
}

const statusList = ORDER_STATUSES.map((s) => `'${s}'`).join(", ");
const cents = (name: string) => ({ type: "integer" as const, name });

export const OrderSchema = new EntitySchema<OrderRow>({
  name: "Order",
  tableName: "orders",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    // Número visível ao cliente (#1001, #1002…)
    number: { type: "integer", generated: "increment", unique: true },
    customerId: { type: "text", name: "customer_id" },
    // Snapshot para os e-mails (o usuário pode mudar ou ser anonimizado)
    customerEmail: { type: "text", name: "customer_email" },
    customerName: { type: "text", name: "customer_name" },
    status: { type: "text" },
    subtotalCents: cents("subtotal_cents"),
    discountCents: cents("discount_cents"),
    shippingCents: cents("shipping_cents"),
    totalCents: cents("total_cents"),
    couponCode: { type: "text", name: "coupon_code", nullable: true },
    shippingService: { type: "text", name: "shipping_service" },
    shippingDays: { type: "smallint", name: "shipping_days" },
    shippingAddress: { type: "jsonb", name: "shipping_address" },
    // CPF do comprador cifrado (AES-256-GCM, dado associado com o id)
    buyerDocumentEnc: {
      type: "text",
      name: "buyer_document_enc",
      nullable: true,
    },
    buyerPhone: { type: "text", name: "buyer_phone", nullable: true },
    paymentMethod: { type: "text", name: "payment_method" },
    paymentId: { type: "uuid", name: "payment_id", nullable: true },
    // Chave do formulário do checkout: o reenvio devolve o mesmo pedido
    checkoutKey: { type: "uuid", name: "checkout_key", nullable: true },
    expiresAt: { type: "timestamptz", name: "expires_at" },
    paidAt: { type: "timestamptz", name: "paid_at", nullable: true },
    // NF-e registrada à mão no /adm (porta InvoiceIssuer, adapter manual)
    invoiceNumber: { type: "text", name: "invoice_number", nullable: true },
    invoiceKey: {
      type: "text",
      name: "invoice_key",
      nullable: true,
      unique: true,
    },
    invoicedAt: { type: "timestamptz", name: "invoiced_at", nullable: true },
    trackingCode: { type: "text", name: "tracking_code", nullable: true },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
    // Concorrência otimista: UPDATE … WHERE version = :lida (ver repositório)
    version: { type: "integer", default: 1 },
  },
  checks: [
    { name: "CHK_orders_status", expression: `"status" IN (${statusList})` },
    {
      name: "CHK_orders_payment_method",
      expression: `"payment_method" IN ('PIX', 'CARTAO')`,
    },
    {
      name: "CHK_orders_totals",
      expression: `"subtotal_cents" >= 0 AND "shipping_cents" >= 0 AND "discount_cents" BETWEEN 0 AND "subtotal_cents" AND "total_cents" = "subtotal_cents" - "discount_cents" + "shipping_cents"`,
    },
    {
      // Nota fiscal registrada por inteiro (número, chave e data) ou nada
      name: "CHK_orders_invoice",
      expression: `("invoice_number" IS NULL) = ("invoice_key" IS NULL) AND ("invoice_key" IS NULL) = ("invoiced_at" IS NULL)`,
    },
  ],
  indices: [
    { name: "IDX_orders_customer", columns: ["customerId", "createdAt"] },
    {
      name: "UQ_orders_checkout_key",
      columns: ["customerId", "checkoutKey"],
      unique: true,
    },
    {
      name: "IDX_orders_awaiting_payment",
      columns: ["expiresAt"],
      where: `"status" IN ('CRIADO', 'AGUARDANDO_PAGAMENTO')`,
    },
    { name: "IDX_orders_paid_at", columns: ["paidAt"] },
    { name: "IDX_orders_status", columns: ["status", "createdAt"] },
  ],
});

export const OrderItemSchema = new EntitySchema<OrderItemRow>({
  name: "OrderItem",
  tableName: "order_items",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    orderId: { type: "uuid", name: "order_id" },
    position: { type: "smallint" },
    // Referências ao catálogo só por SKU e id; o resto é snapshot da compra
    sku: { type: "text" },
    productId: { type: "uuid", name: "product_id" },
    productName: { type: "text", name: "product_name" },
    // Pedidos anteriores ao formato (N6) eram todos quadrados
    format: { type: "text", default: "QUADRADO" },
    size: { type: "text" },
    material: { type: "text" },
    unitPriceCents: cents("unit_price_cents"),
    quantity: { type: "integer" },
    discountCents: cents("discount_cents"),
    totalCents: cents("total_cents"),
    artistId: { type: "text", name: "artist_id", nullable: true },
    commissionBps: { type: "integer", name: "commission_bps", nullable: true },
  },
  relations: {
    order: {
      type: "many-to-one",
      target: "Order",
      joinColumn: { name: "order_id" },
      onDelete: "RESTRICT",
    },
  } as never,
  checks: [
    {
      name: "CHK_order_items_values",
      expression: `"quantity" >= 1 AND "unit_price_cents" >= 0 AND "discount_cents" >= 0 AND "total_cents" = "unit_price_cents" * "quantity" - "discount_cents"`,
    },
  ],
  indices: [{ name: "IDX_order_items_order", columns: ["orderId"] }],
});

export const OrderStatusHistorySchema = new EntitySchema<OrderStatusHistoryRow>(
  {
    name: "OrderStatusHistory",
    tableName: "order_status_history",
    columns: {
      id: { type: "uuid", primary: true, generated: "uuid" },
      orderId: { type: "uuid", name: "order_id" },
      fromStatus: { type: "text", name: "from_status", nullable: true },
      toStatus: { type: "text", name: "to_status" },
      actorId: { type: "text", name: "actor_id", nullable: true },
      reason: { type: "text", nullable: true },
      at: { type: "timestamptz" },
    },
    relations: {
      order: {
        type: "many-to-one",
        target: "Order",
        joinColumn: { name: "order_id" },
        onDelete: "RESTRICT",
      },
    } as never,
    indices: [
      { name: "IDX_order_status_history_order", columns: ["orderId", "at"] },
    ],
  },
);

export interface SavedAddressRow {
  id: string;
  customerId: string;
  label: string | null;
  address: ShippingAddress;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Endereços guardados na conta (L2), até 5; um padrão por cliente. */
export const SavedAddressSchema = new EntitySchema<SavedAddressRow>({
  name: "SavedAddress",
  tableName: "saved_addresses",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    customerId: { type: "text", name: "customer_id" },
    label: { type: "text", nullable: true },
    address: { type: "jsonb" },
    isDefault: { type: "boolean", name: "is_default", default: false },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  indices: [
    { name: "IDX_saved_addresses_customer", columns: ["customerId"] },
    {
      name: "UQ_saved_addresses_default",
      columns: ["customerId"],
      unique: true,
      where: `"is_default"`,
    },
  ],
});

export const orderingSchemas = [
  OrderSchema,
  OrderItemSchema,
  OrderStatusHistorySchema,
  SavedAddressSchema,
];
