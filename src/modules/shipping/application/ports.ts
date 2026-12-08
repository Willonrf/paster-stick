import type { EntityManager } from "typeorm";
import type { Cents } from "@/shared/money";
import type { CarrierQuote } from "../domain/options";
import type { Parcel } from "../domain/parcel";
import type { Sender } from "../domain/sender";
import type { Shipment } from "../domain/shipment";
import type { ShippingSettings } from "../domain/settings";

/** Cotação de frete na transportadora (Melhor Envio no MVP). */
export interface ShippingQuoter {
  /** Falha de rede ou da API: lança erro (vira ShippingUnavailableError). */
  quote(request: {
    fromPostalCode: string;
    toPostalCode: string;
    parcel: Parcel;
    insuranceCents: Cents;
  }): Promise<CarrierQuote[]>;
}

export interface ShippingSettingsRepository {
  get(manager: EntityManager): Promise<ShippingSettings>;
  save(manager: EntityManager, settings: ShippingSettings): Promise<void>;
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

/** Endereço encontrado pelo CEP (autopreenchimento do checkout). */
export interface FoundAddress {
  postalCode: string;
  street: string;
  district: string;
  city: string;
  state: string;
}

/** Busca de endereço por CEP (ViaCEP no MVP). null: CEP sem cadastro. */
export interface AddressLookup {
  find(postalCode: string): Promise<FoundAddress | null>;
}

/** Remetente gravado nas configurações (o CEP vem do CEP de origem). */
export interface SenderRepository {
  get(manager: EntityManager): Promise<Sender | null>;
  save(manager: EntityManager, sender: Sender): Promise<void>;
}

/** Pessoa ou loja na etiqueta. */
export interface LabelParty {
  name: string;
  /** CPF (pessoa) ou CNPJ (loja), só dígitos. */
  document: string;
  kind: "pessoa" | "empresa";
  stateRegister: string | null;
  phone: string | null;
  email: string;
  postalCode: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  state: string;
}

export interface LabelRequest {
  /** PAC ou SEDEX. */
  service: string;
  from: LabelParty;
  to: LabelParty;
  products: { name: string; quantity: number; unitCents: Cents }[];
  parcel: Parcel;
  insuranceCents: Cents;
  invoiceKey: string;
  /** Aparece na etiqueta (ex.: número do pedido). */
  reminder: string;
}

/** Situação do envio na transportadora (lida antes de cada passo). */
export type RemoteLabelStatus =
  "no_carrinho" | "paga" | "gerada" | "postada" | "cancelada";

/**
 * Compra de etiquetas (Melhor Envio no MVP). Cada passo é separado para o
 * caso de uso retomar de onde parou: o pagamento nunca é repetido.
 */
export interface ShippingLabeler {
  readonly provider: "melhor_envio" | "simulado";
  addToCart(
    request: LabelRequest,
  ): Promise<{ providerShipmentId: string; priceCents: Cents }>;
  status(
    providerShipmentId: string,
  ): Promise<{ status: RemoteLabelStatus; trackingCode: string | null }>;
  /** Paga com o saldo da carteira. */
  checkout(providerShipmentId: string): Promise<void>;
  generate(providerShipmentId: string): Promise<void>;
  /** Link da etiqueta para imprimir. */
  print(providerShipmentId: string): Promise<string>;
}

export interface ShipmentRepository {
  findByOrder(
    manager: EntityManager,
    orderId: string,
  ): Promise<Shipment | null>;
  /** Cria o envio do pedido se ainda não existe (único por pedido). */
  ensure(
    manager: EntityManager,
    shipment: Pick<
      Shipment,
      "orderId" | "orderNumber" | "provider" | "service"
    >,
  ): Promise<void>;
  /**
   * Trava o envio do pedido por alguns minutos para uma compra (UPDATE …
   * WHERE trava vencida). false = outra pessoa está comprando agora.
   */
  claim(manager: EntityManager, orderId: string, until: Date): Promise<boolean>;
  release(manager: EntityManager, orderId: string): Promise<void>;
  /**
   * ENVIADA com o rastreio, só se a etiqueta estiver pronta ou nada tiver
   * sido comprado (vira manual), sem compra em andamento e ainda não
   * marcado. false = outra ação mudou o envio antes.
   */
  ship(
    manager: EntityManager,
    orderId: string,
    shipped: { trackingCode: string; shippedAt: Date },
  ): Promise<boolean>;
  update(
    manager: EntityManager,
    orderId: string,
    patch: Partial<
      Pick<
        Shipment,
        | "provider"
        | "providerShipmentId"
        | "status"
        | "priceCents"
        | "labelUrl"
        | "trackingCode"
        | "shippedAt"
      >
    >,
  ): Promise<void>;
}

/** Pedido lido do módulo ordering (API pública). */
export interface ShippingOrder {
  id: string;
  number: number;
  status: string;
  customerId: string;
  customerEmail: string;
  customerName: string;
  shippingService: string;
  address: {
    recipient: string;
    postalCode: string;
    street: string;
    number: string;
    complement: string | null;
    district: string;
    city: string;
    state: string;
  };
  items: {
    productName: string;
    quantity: number;
    totalCents: Cents;
  }[];
  invoice: { key: string } | null;
}

export interface OrdersPort {
  find(orderId: string): Promise<ShippingOrder | null>;
}
