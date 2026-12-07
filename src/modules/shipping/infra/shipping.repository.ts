import type { ShippingSettingsRepository } from "../application/ports";
import { DEFAULT_SHIPPING_SETTINGS } from "../domain/settings";
import { ShippingSettingsSchema } from "./shipping.schema";

export const typeormShippingSettings: ShippingSettingsRepository = {
  async get(manager) {
    const row = await manager.findOneBy(ShippingSettingsSchema, { id: 1 });
    if (!row) return DEFAULT_SHIPPING_SETTINGS;
    return {
      originPostalCode: row.originPostalCode,
      freeShippingMinCents: row.freeShippingMinCents,
    };
  },
  async save(manager, settings) {
    await manager.upsert(ShippingSettingsSchema, { id: 1, ...settings }, [
      "id",
    ]);
  },
};
