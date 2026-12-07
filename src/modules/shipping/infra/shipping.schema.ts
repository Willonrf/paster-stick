import { EntitySchema } from "typeorm";

export interface ShippingSettingsRow {
  id: number;
  originPostalCode: string | null;
  freeShippingMinCents: number | null;
}

export const ShippingSettingsSchema = new EntitySchema<ShippingSettingsRow>({
  name: "ShippingSettings",
  tableName: "shipping_settings",
  columns: {
    id: { type: "smallint", primary: true },
    originPostalCode: {
      type: "text",
      name: "origin_postal_code",
      nullable: true,
    },
    freeShippingMinCents: {
      type: "integer",
      name: "free_shipping_min_cents",
      nullable: true,
    },
  },
  checks: [
    { name: "CHK_shipping_settings_single_row", expression: `"id" = 1` },
    {
      name: "CHK_shipping_settings_origin",
      expression: `"origin_postal_code" ~ '^[0-9]{8}$'`,
    },
    {
      name: "CHK_shipping_settings_free_min",
      expression: `"free_shipping_min_cents" > 0`,
    },
  ],
});

export const shippingSchemas = [ShippingSettingsSchema];
