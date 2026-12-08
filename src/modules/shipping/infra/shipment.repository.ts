import type {
  SenderRepository,
  ShipmentRepository,
} from "../application/ports";
import type { Shipment } from "../domain/shipment";
import {
  ShipmentSchema,
  ShippingSettingsSchema,
  type ShipmentRow,
} from "./shipping.schema";

const toShipment = (row: ShipmentRow): Shipment => ({
  id: row.id,
  orderId: row.orderId,
  orderNumber: row.orderNumber,
  provider: row.provider,
  providerShipmentId: row.providerShipmentId,
  service: row.service,
  status: row.status,
  priceCents: row.priceCents,
  labelUrl: row.labelUrl,
  trackingCode: row.trackingCode,
  shippedAt: row.shippedAt,
  createdAt: row.createdAt,
});

export const typeormShipmentRepository: ShipmentRepository = {
  async findByOrder(manager, orderId) {
    const row = await manager.findOneBy(ShipmentSchema, { orderId });
    return row ? toShipment(row) : null;
  },

  async ensure(manager, shipment) {
    await manager
      .createQueryBuilder()
      .insert()
      .into(ShipmentSchema)
      .values(shipment)
      .orIgnore()
      .execute();
  },

  async claim(manager, orderId, until) {
    const result = await manager
      .createQueryBuilder()
      .update(ShipmentSchema)
      .set({ lockedUntil: until })
      .where(
        "order_id = :orderId AND status <> 'ENVIADA' AND (locked_until IS NULL OR locked_until < now())",
        { orderId },
      )
      .execute();
    return result.affected === 1;
  },

  async release(manager, orderId) {
    await manager.update(ShipmentSchema, { orderId }, { lockedUntil: null });
  },

  async update(manager, orderId, patch) {
    await manager.update(ShipmentSchema, { orderId }, patch);
  },

  async ship(manager, orderId, shipped) {
    const result = await manager
      .createQueryBuilder()
      .update(ShipmentSchema)
      .set({
        status: "ENVIADA",
        ...shipped,
        provider: () =>
          "CASE WHEN provider_shipment_id IS NULL THEN 'manual' ELSE provider END",
      })
      .where(
        `order_id = :orderId AND status <> 'ENVIADA'
         AND (status = 'ETIQUETA_GERADA' OR provider_shipment_id IS NULL)
         AND (locked_until IS NULL OR locked_until < now())`,
        { orderId },
      )
      .execute();
    return result.affected === 1;
  },
};

export const typeormSenderRepository: SenderRepository = {
  async get(manager) {
    const row = await manager.findOneBy(ShippingSettingsSchema, { id: 1 });
    return row?.sender ?? null;
  },
  async save(manager, sender) {
    await manager.upsert(ShippingSettingsSchema, { id: 1, sender }, ["id"]);
  },
};
