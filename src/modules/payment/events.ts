/** Eventos publicados pelo módulo payment (contratos versionados). */
import type { Cents } from "@/shared/money";
import type { PaymentMethod, PaymentStatus } from "./domain/payment";

export {
  PAGAMENTO_APROVADO,
  PAGAMENTO_CRIADO,
  PAGAMENTO_RECUSADO,
  PAGAMENTO_REEMBOLSADO,
} from "./domain/payment";

/**
 * Payload v1 de `pagamento.criado`, `pagamento.aprovado`, `pagamento.recusado`
 * e `pagamento.reembolsado` (status REEMBOLSADO ou ESTORNADO, o chargeback).
 */
export interface PagamentoV1 {
  paymentId: string;
  orderId: string;
  orderNumber: number;
  customerId: string;
  email: string;
  name: string;
  method: PaymentMethod;
  status: PaymentStatus;
  statusDetail: string | null;
  amountCents: Cents;
}
