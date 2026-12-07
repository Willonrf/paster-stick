import { describe, expect, it } from "vitest";
import type { EntityManager } from "typeorm";
import { createMemoryQuoter } from "../infra/memory-quoter";
import type { ShippingSettings } from "../domain/settings";
import { ShippingError } from "../domain/errors";
import { makeShipping } from "./shipping";

const manager = {} as EntityManager;
const settingsRepo = (settings: ShippingSettings) => ({
  get: async () => settings,
  save: async () => {},
});
const quotes = [
  { service: "SEDEX" as const, priceCents: 3000, deliveryDays: 2 },
  { service: "PAC" as const, priceCents: 1800, deliveryDays: 6 },
];
const make = (
  quoter: ReturnType<typeof createMemoryQuoter>["quoter"],
  settings: ShippingSettings = {
    originPostalCode: "38742272",
    freeShippingMinCents: 10000,
  },
) =>
  makeShipping({
    quoter,
    settings: settingsRepo(settings),
    recordAuditLog: async () => {},
  });

describe("cotação de frete", () => {
  it("cota a partir da origem com o pacote e o seguro dos itens", async () => {
    const { quoter, requests } = createMemoryQuoter(quotes);
    const quote = await make(quoter).quote(manager, {
      postalCode: "96020-360",
      quantity: 12,
      itemsTotalCents: 12000,
    });
    expect(requests[0]).toMatchObject({
      fromPostalCode: "38742272",
      toPostalCode: "96020360",
      insuranceCents: 12000,
      parcel: { heightCm: 2 },
    });
    expect(quote.options[0]).toMatchObject({
      service: "PAC",
      priceCents: 0,
      free: true,
    });
  });

  it("explica CEP inválido, sem origem, sem serviço e falha da transportadora", async () => {
    const input = {
      postalCode: "96020360",
      quantity: 1,
      itemsTotalCents: 1000,
    };
    await expect(
      make(createMemoryQuoter(quotes).quoter).quote(manager, {
        ...input,
        postalCode: "123",
      }),
    ).rejects.toMatchObject({ name: "ShippingError" });
    await expect(
      make(createMemoryQuoter(quotes).quoter, {
        originPostalCode: null,
        freeShippingMinCents: null,
      }).quote(manager, input),
    ).rejects.toMatchObject({ name: "ShippingUnavailableError" });
    await expect(
      make(createMemoryQuoter([]).quoter).quote(manager, input),
    ).rejects.toThrow("Não há entrega");
    await expect(
      make(createMemoryQuoter(new Error("timeout")).quoter).quote(
        manager,
        input,
      ),
    ).rejects.toMatchObject({ name: "ShippingUnavailableError" });
    await expect(
      make(
        createMemoryQuoter(new ShippingError("CEP não encontrado.")).quoter,
      ).quote(manager, input),
    ).rejects.toMatchObject({
      name: "ShippingError",
      message: "CEP não encontrado.",
    });
  });
});
