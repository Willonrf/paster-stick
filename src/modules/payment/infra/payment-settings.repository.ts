import { DEFAULT_INSTALLMENT_SETTINGS } from "../domain/payment";
import type { PaymentSettingsRepository } from "../application/ports";
import { PaymentSettingsSchema } from "./payment.schema";

export const typeormPaymentSettingsRepository: PaymentSettingsRepository = {
  async get(manager) {
    const row = await manager.findOneBy(PaymentSettingsSchema, { id: 1 });
    if (!row) return DEFAULT_INSTALLMENT_SETTINGS;
    return {
      maxInstallments: row.maxInstallments,
      minInstallmentCents: row.minInstallmentCents,
    };
  },

  async save(manager, settings) {
    await manager.upsert(PaymentSettingsSchema, { id: 1, ...settings }, ["id"]);
  },
};
