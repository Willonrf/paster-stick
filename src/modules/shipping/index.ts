import { recordAuditLog } from "@/modules/audit";
import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import type { Cents } from "@/shared/money";
import { outboxEventBus } from "@/shared/events";
import { makeExpedition } from "./application/expedition";
import { makeShipping } from "./application/shipping";
import { normalizePostalCode } from "./domain/postal-code";
import type { Sender } from "./domain/sender";
import type { ShippingSettings } from "./domain/settings";
import { addressLookupFromEnv } from "./infra/address-lookup";
import { labelMode, lazyLabeler } from "./infra/labeler-from-env";
import { orderingOrders } from "./infra/orders-adapter";
import { lazyQuoter } from "./infra/quoter-from-env";
import {
  typeormSenderRepository,
  typeormShipmentRepository,
} from "./infra/shipment.repository";
import { typeormShippingSettings } from "./infra/shipping.repository";
import { loggerFor } from "@/shared/log";

const log = loggerFor("shipping");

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
export type { Sender } from "./domain/sender";
export {
  trackingUrl,
  type Shipment,
  type ShipmentStatus,
} from "./domain/shipment";
export { PEDIDO_ENVIADO, type PedidoEnviadoV1 } from "./events";
export type { LabelMode } from "./infra/labeler-from-env";

const shipping = makeShipping({
  quoter: lazyQuoter(),
  settings: typeormShippingSettings,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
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
    log.error({ error }, "Falha na busca de CEP");
    return null;
  }
}

const expedition = makeExpedition({
  orders: orderingOrders,
  labeler: lazyLabeler(),
  shipments: typeormShipmentRepository,
  senders: typeormSenderRepository,
  settings: typeormShippingSettings,
  events: outboxEventBus,
  recordAuditLog: (manager, entry) => recordAuditLog(manager, entry),
  labelMode: () => labelMode(),
  read,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Envio do pedido (etiqueta, rastreio) para a equipe. */
export const getOrderShipment = (actor: CurrentUser, orderId: string) =>
  expedition.forOrder(actor, orderId);

/** Remetente das etiquetas (configurações de frete). */
export const getSender = () => expedition.sender();

export const updateSender = (actor: CurrentUser, sender: Sender) =>
  expedition.updateSender(actor, sender);

/** Compra a etiqueta no Melhor Envio (gasta saldo; retoma de onde parou). Só ADMIN. */
export const buyShippingLabel = (
  actor: CurrentUser,
  input: { orderId: string; recipientDocument: string; recipientPhone: string },
) => expedition.buyLabel(actor, input);

/** Pacote postado: grava o rastreio e publica `pedido.enviado`. */
export const markOrderShipped = (
  actor: CurrentUser,
  input: { orderId: string; trackingCode: string },
) => expedition.markShipped(actor, input);

/** Onde a compra de etiquetas acontece agora (simulado, sandbox, produção). */
export const currentLabelMode = () => labelMode();
