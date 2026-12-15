import type { EntityManager } from "typeorm";
import type { Cents } from "@/shared/money";
import type {
  InstallmentSettings,
  Payment,
  PaymentMethod,
  PaymentStatus,
} from "../domain/payment";

/** Pagamento como o gateway informa (a API é a fonte da verdade). */
export interface GatewayPayment {
  providerPaymentId: string;
  /** external_reference: id do pedido. */
  orderId: string;
  method: PaymentMethod;
  status: PaymentStatus;
  statusDetail: string | null;
  amountCents: Cents;
  installments: number | null;
  pixCode: string | null;
  expiresAt: Date | null;
  raw: object;
}

export interface CardData {
  token: string;
  paymentMethodId: string;
  /** `payment_type_id` do Brick (credit_card ou debit_card), se informado. */
  paymentTypeId?: string | null;
  issuerId: string | null;
  installments: number;
  payerEmail: string;
  identification: { type: string; number: string } | null;
}

/**
 * Dados do pedido enviados com a cobrança: melhoram a aprovação (antifraude)
 * e a nota de qualidade da integração no Mercado Pago.
 */
export interface ChargeDetails {
  payer: {
    firstName: string;
    lastName: string;
    /** Cadastro do cliente na loja: conta antiga pesa a favor no antifraude. */
    registeredAt: Date | null;
    /** CPF (11 dígitos) informado no checkout; nulo nos pedidos antigos. */
    document: string | null;
    /** Telefone com DDD (10 ou 11 dígitos); nulo nos pedidos antigos. */
    phone: string | null;
  };
  address: {
    postalCode: string;
    street: string;
    number: string;
    complement: string | null;
    district: string;
    city: string;
    state: string;
  };
  /** Itens do pedido; a soma com frete e desconto fecha o total cobrado. */
  items: {
    code: string;
    title: string;
    description: string;
    quantity: number;
    unitPriceCents: Cents;
  }[];
  shipping: { label: string; cents: Cents };
  discountCents: Cents;
  /** Device ID do script de segurança do Mercado Pago (antifraude), se houver. */
  deviceId: string | null;
}

/** Porta do gateway de pagamento (Mercado Pago no MVP). */
export interface PaymentGateway {
  readonly provider: string;
  createPix(input: {
    idempotencyKey: string;
    orderId: string;
    description: string;
    amountCents: Cents;
    payerEmail: string;
    expiresAt: Date;
    details: ChargeDetails;
  }): Promise<GatewayPayment>;
  createCard(input: {
    idempotencyKey: string;
    orderId: string;
    description: string;
    amountCents: Cents;
    card: CardData;
    details: ChargeDetails;
  }): Promise<GatewayPayment>;
  getPayment(providerPaymentId: string): Promise<GatewayPayment>;
  /**
   * Cancela uma cobrança pendente (ex.: o Pix de um pedido já pago com
   * cartão). Leva os dados locais para o gateway simulado, que não guarda
   * cobranças de outro processo.
   */
  cancel(
    payment: Pick<
      Payment,
      "providerPaymentId" | "orderId" | "method" | "amountCents"
    >,
  ): Promise<GatewayPayment>;
  /**
   * Reembolso total de uma cobrança aprovada (idempotente por cobrança: repetir
   * devolve o estado atual). Leva os dados locais pelo mesmo motivo do cancel.
   */
  refund(
    payment: Pick<
      Payment,
      "providerPaymentId" | "orderId" | "method" | "amountCents"
    >,
  ): Promise<GatewayPayment>;
}

/** Pedido visto pelo pagamento (API pública do módulo ordering). */
export interface OrderForPayment {
  id: string;
  number: number;
  customerId: string;
  customerEmail: string;
  customerName: string;
  customerRegisteredAt: Date | null;
  /** CPF e telefone do checkout (nulos em pedidos antigos ou anonimizados). */
  buyer: { document: string; phone: string } | null;
  items: {
    sku: string;
    productName: string;
    size: string;
    material: string;
    unitPriceCents: Cents;
    quantity: number;
  }[];
  subtotalCents: Cents;
  discountCents: Cents;
  shippingCents: Cents;
  totalCents: Cents;
  shippingService: string;
  address: ChargeDetails["address"];
  status: string;
  expiresAt: Date;
}

export interface OrderPort {
  find(orderId: string): Promise<OrderForPayment | null>;
}

export interface PaymentSettingsRepository {
  get(manager: EntityManager): Promise<InstallmentSettings>;
  save(manager: EntityManager, settings: InstallmentSettings): Promise<void>;
}

export interface PaymentRepository {
  /** Insere (se ainda não existe) e trava a linha do pagamento do gateway. */
  lockOrInsert(
    manager: EntityManager,
    payment: Omit<Payment, "id" | "createdAt"> & { raw: object },
  ): Promise<{ payment: Payment; inserted: boolean }>;
  updateStatus(
    manager: EntityManager,
    id: string,
    change: Pick<Payment, "status" | "statusDetail"> & { raw: object },
  ): Promise<void>;
  listByOrder(manager: EntityManager, orderId: string): Promise<Payment[]>;
  countByOrder(
    manager: EntityManager,
    orderId: string,
    method: PaymentMethod,
  ): Promise<number>;
  countRecentByCustomer(
    manager: EntityManager,
    customerId: string,
    method: PaymentMethod,
    since: Date,
  ): Promise<number>;
}
