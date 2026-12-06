import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import type { Cents } from "@/shared/money";
import { makeShipping } from "./application/shipping";
import type { ShippingSettings } from "./domain/settings";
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
