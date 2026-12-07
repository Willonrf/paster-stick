/** Eventos publicados pelo módulo payment (contratos versionados). */
import type { Cents } from "@/shared/money";
import type { PaymentMethod, PaymentStatus } from "./domain/payment";

export {
  PAGAMENTO_APROVADO,
  PAGAMENTO_CRIADO,
  PAGAMENTO_RECUSADO,
} from "./domain/payment";

/** Payload de `pagamento.criado`, `pagamento.aprovado` e `pagamento.recusado` v1. */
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
