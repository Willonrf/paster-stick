import { describe, expect, it } from "vitest";
import type { ShippingAddress } from "./order";
import {
  MAX_SAVED_ADDRESSES,
  assertCanSaveAnother,
  formatAddressLine,
  sortSavedAddresses,
  type SavedAddress,
} from "./saved-address";

const address: ShippingAddress = {
  recipient: "Ana",
  postalCode: "01310100",
  street: "Avenida Paulista",
  number: "1000",
  complement: "ap 12",
  district: "Bela Vista",
  city: "São Paulo",
  state: "SP",
};

const saved = (id: string, isDefault: boolean, day: number): SavedAddress => ({
  id,
  label: null,
  address,
  isDefault,
  createdAt: new Date(2026, 11, day),
});

describe("endereços salvos", () => {
  it("guarda até 5 por conta", () => {
    expect(() => assertCanSaveAnother(MAX_SAVED_ADDRESSES - 1)).not.toThrow();
    expect(() => assertCanSaveAnother(MAX_SAVED_ADDRESSES)).toThrow(
      "Você pode guardar até 5 endereços",
    );
  });

  it("o padrão vem primeiro, depois os mais novos", () => {
    const sorted = sortSavedAddresses([
      saved("antigo", false, 1),
      saved("padrao", true, 2),
      saved("novo", false, 3),
    ]);
    expect(sorted.map((a) => a.id)).toEqual(["padrao", "novo", "antigo"]);
  });

  it("monta a linha do endereço, com e sem complemento", () => {
    expect(formatAddressLine(address)).toBe(
      "Avenida Paulista, 1000, ap 12 · Bela Vista · São Paulo/SP · CEP 01310-100",
    );
    expect(formatAddressLine({ ...address, complement: null })).toBe(
      "Avenida Paulista, 1000 · Bela Vista · São Paulo/SP · CEP 01310-100",
    );
  });
});
