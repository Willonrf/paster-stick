import type { EntityManager } from "typeorm";
import type { Cents } from "@/shared/money";
import type { CarrierQuote } from "../domain/options";
import type { Parcel } from "../domain/parcel";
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
