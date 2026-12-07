import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import type { Cents } from "@/shared/money";
import { makeShipping } from "./application/shipping";
import { normalizePostalCode } from "./domain/postal-code";
import type { ShippingSettings } from "./domain/settings";
import { addressLookupFromEnv } from "./infra/address-lookup";
import { lazyQuoter } from "./infra/quoter-from-env";
import { typeormShippingSettings } from "./infra/shipping.repository";

export { shippingSchemas } from "./infra/shipping.schema";
export { ShippingError, ShippingUnavailableError } from "./domain/errors";
export {
  SERVICE_LABELS,
  isService,
  type ShippingOption,
  type ShippingService,
} from "./domain/options";
export { formatPostalCode, normalizePostalCode } from "./domain/postal-code";
export type { ShippingSettings } from "./domain/settings";
export type { ShippingQuote } from "./application/shipping";
export type { FoundAddress } from "./application/ports";

const shipping = makeShipping({
  quoter: lazyQuoter(),
  settings: typeormShippingSettings,
  recordAuditLog,
});

const read = async () => (await getDataSource()).manager;

/** Opções de frete (PAC/SEDEX) para N adesivos, com o frete grátis aplicado. */
export const quoteShipping = async (input: {
  postalCode: string;
  quantity: number;
  itemsTotalCents: Cents;
}) => shipping.quote(await read(), input);

export const getShippingSettings = async () => shipping.settings(await read());

export const updateShippingSettings = async (
  actor: CurrentUser,
  settings: ShippingSettings,
) =>
  (await getDataSource()).transaction((manager) =>
    shipping.updateSettings(manager, actor, settings),
  );

const addressLookup = addressLookupFromEnv();

/**
 * Endereço pelo CEP para autopreencher o checkout. Falha de rede ou CEP sem
 * cadastro devolvem null: o cliente digita o endereço.
 */
export async function lookupAddress(postalCode: string) {
  const cep = normalizePostalCode(postalCode);
  if (!cep) return null;
  try {
    return await addressLookup.find(cep);
  } catch (error) {
    console.error("Falha na busca de CEP", error);
    return null;
  }
}
