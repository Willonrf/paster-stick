import { EntitySchema } from "typeorm";
import {
  PAYMENT_STATUSES,
  type PaymentMethod,
  type PaymentStatus,
} from "../domain/payment";

export interface PaymentRow {
  id: string;
  orderId: string;
  customerId: string;
  provider: string;
  providerPaymentId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  statusDetail: string | null;
  amountCents: number;
  installments: number | null;
  pixCode: string | null;
  expiresAt: Date | null;
  rawPayload: object;
  createdAt: Date;
  updatedAt: Date;
}

export const PaymentSchema = new EntitySchema<PaymentRow>({
  name: "Payment",
  tableName: "payments",
  columns: {
    id: { type: "uuid", primary: true, generated: "uuid" },
    // Referência ao pedido (módulo ordering) só pelo id
    orderId: { type: "uuid", name: "order_id" },
    customerId: { type: "text", name: "customer_id" },
    provider: { type: "text" },
    providerPaymentId: { type: "text", name: "provider_payment_id" },
    method: { type: "text" },
    status: { type: "text" },
    statusDetail: { type: "text", name: "status_detail", nullable: true },
    amountCents: { type: "integer", name: "amount_cents" },
    installments: { type: "smallint", nullable: true },
    pixCode: { type: "text", name: "pix_code", nullable: true },
    expiresAt: { type: "timestamptz", name: "expires_at", nullable: true },
    // Última resposta da API do gateway (auditoria e suporte)
    rawPayload: { type: "jsonb", name: "raw_payload" },
    createdAt: { type: "timestamptz", name: "created_at", createDate: true },
    updatedAt: { type: "timestamptz", name: "updated_at", updateDate: true },
  },
  uniques: [
    {
      // Idempotência do webhook: um registro por pagamento do gateway
      name: "UQ_payments_provider_payment",
      columns: ["provider", "providerPaymentId"],
    },
  ],
  checks: [
    {
      name: "CHK_payments_status",
      expression: `"status" IN (${PAYMENT_STATUSES.map((s) => `'${s}'`).join(", ")})`,
    },
    {
      name: "CHK_payments_method",
      expression: `"method" IN ('PIX', 'CARTAO')`,
    },
    { name: "CHK_payments_amount", expression: `"amount_cents" > 0` },
  ],
  indices: [{ name: "IDX_payments_order", columns: ["orderId", "createdAt"] }],
});

export const paymentSchemas = [PaymentSchema];
