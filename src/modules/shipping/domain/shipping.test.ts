import { describe, expect, it } from "vitest";
import { applyFreeShipping, isService, type CarrierQuote } from "./options";
import { parcelFor } from "./parcel";
import { formatPostalCode, normalizePostalCode } from "./postal-code";
import { assertShippingSettings } from "./settings";

describe("CEP", () => {
  it.each([
    ["01310-100", "01310100"],
    [" 01310100 ", "01310100"],
    ["01.310-100", "01310100"],
  ])("normaliza %s", (raw, cep) => {
    expect(normalizePostalCode(raw)).toBe(cep);
  });

  it.each(["", "1234567", "123456789", "abcde-fgh", "00000-000"])(
    "recusa %j",
    (raw) => expect(normalizePostalCode(raw)).toBeNull(),
  );

  it("formata com hífen", () => {
    expect(formatPostalCode("01310100")).toBe("01310-100");
  });
});

describe("pacote", () => {
  it("cresce com a quantidade", () => {
    expect(parcelFor(1)).toEqual({
      widthCm: 16,
      lengthCm: 20,
      heightCm: 2,
      weightKg: 0.043,
    });
    expect(parcelFor(250)).toMatchObject({ heightCm: 4, weightKg: 0.79 });
  });

  it("recusa quantidade inválida", () => {
    expect(() => parcelFor(0)).toThrow();
    expect(() => parcelFor(1.5)).toThrow();
  });
});

describe("frete grátis", () => {
  const quotes: CarrierQuote[] = [
    { service: "SEDEX", priceCents: 2890, deliveryDays: 2 },
    { service: "PAC", priceCents: 1590, deliveryDays: 7 },
  ];

  it("ordena do mais barato e mostra quanto falta", () => {
    const { options, missingForFreeCents } = applyFreeShipping(
      quotes,
      8000,
      10000,
    );
    expect(options.map((o) => o.service)).toEqual(["PAC", "SEDEX"]);
    expect(options.every((o) => !o.free)).toBe(true);
    expect(missingForFreeCents).toBe(2000);
  });

  it("zera só o serviço mais barato ao atingir o mínimo", () => {
    const { options, missingForFreeCents } = applyFreeShipping(
      quotes,
      10000,
      10000,
    );
    expect(options[0]).toMatchObject({
      service: "PAC",
      priceCents: 0,
      carrierPriceCents: 1590,
      free: true,
    });
    expect(options[1]).toMatchObject({ priceCents: 2890, free: false });
    expect(missingForFreeCents).toBeNull();
  });

  it("sem mínimo configurado não há frete grátis", () => {
    const result = applyFreeShipping(quotes, 99999, null);
    expect(result.options.some((o) => o.free)).toBe(false);
    expect(result.missingForFreeCents).toBeNull();
  });

  it("reconhece os serviços", () => {
    expect(isService("PAC")).toBe(true);
    expect(isService("JADLOG")).toBe(false);
  });
});

describe("configurações de frete", () => {
  it("valida CEP de origem e mínimo", () => {
    expect(() =>
      assertShippingSettings({
        originPostalCode: "01310100",
        freeShippingMinCents: 15000,
      }),
    ).not.toThrow();
    expect(() =>
      assertShippingSettings({
        originPostalCode: null,
        freeShippingMinCents: null,
      }),
    ).not.toThrow();
    expect(() =>
      assertShippingSettings({
        originPostalCode: "0131",
        freeShippingMinCents: null,
      }),
    ).toThrow("CEP de origem");
    expect(() =>
      assertShippingSettings({
        originPostalCode: null,
        freeShippingMinCents: 0,
      }),
    ).toThrow("maior que zero");
  });
});
