import type { ChargeDetails } from "../../application/ports";

/** Pedido de R$ 19,94: 1 adesivo de R$ 10,00 + frete de R$ 9,94. */
export const chargeDetails: ChargeDetails = {
  payer: {
    firstName: "Ana",
    lastName: "Clara Souza",
    registeredAt: new Date("2026-11-20T13:00:00.000Z"),
    document: "52998224725",
    phone: "11912345678",
  },
  address: {
    postalCode: "01310100",
    street: "Avenida Paulista",
    number: "1000",
    complement: null,
    district: "Bela Vista",
    city: "São Paulo",
    state: "SP",
  },
  items: [
    {
      code: "PS-PASTEL-8x8-VB",
      title: "Pastel Voador",
      description: "Adesivo 8 × 8 cm · Vinil brilho",
      quantity: 1,
      unitPriceCents: 1000,
    },
  ],
  shipping: { label: "Frete SEDEX", cents: 994 },
  discountCents: 0,
  deviceId: "armor.device-de-teste",
};
