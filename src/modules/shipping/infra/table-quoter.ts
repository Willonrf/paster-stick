import type { ShippingQuoter } from "../application/ports";

/**
 * Estimativa local, sem transportadora: desenvolvimento e E2E. Preço e prazo
 * crescem com a distância entre as regiões do CEP (primeiro dígito) e o peso.
 */
export const tableQuoter: ShippingQuoter = {
  async quote({ fromPostalCode, toPostalCode, parcel }) {
    const distance = Math.abs(
      Number(fromPostalCode[0]) - Number(toPostalCode[0]),
    );
    const weight = Math.ceil(parcel.weightKg * 10) * 50;
    return [
      {
        service: "PAC",
        priceCents: 1490 + 250 * distance + weight,
        deliveryDays: 4 + distance,
      },
      {
        service: "SEDEX",
        priceCents: 2490 + 450 * distance + 2 * weight,
        deliveryDays: 1 + Math.ceil(distance / 2),
      },
    ];
  },
};
