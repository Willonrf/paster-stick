import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { OrderError } from "./errors";
import { accessKeyCheckDigit, formatAccessKey, parseInvoice } from "./invoice";

/** Chave de teste: RS, 12/2026, CNPJ fictício, modelo 55, série 1, nota 1234. */
const withDigit = (first43: string) => first43 + accessKeyCheckDigit(first43);
const KEY = withDigit("4326121234567800019555001000001234112345678");
const at = new Date("2026-12-08T12:00:00Z");

describe("parseInvoice", () => {
  it("aceita número e chave válidos (com espaços e zeros à esquerda)", () => {
    expect(
      parseInvoice({ number: "000.001.234", key: formatAccessKey(KEY) }, at),
    ).toEqual({ number: "1234", key: KEY, issuedAt: at });
  });

  it("calcula o dígito verificador do módulo 11", () => {
    // Exemplo do Manual de Orientação do Contribuinte
    expect(
      accessKeyCheckDigit("5206043300991100250655012000000780026730161"),
    ).toBe(5);
  });

  it.each([
    ["chave curta", "1234", KEY.slice(1)],
    [
      "outro modelo",
      "1234",
      withDigit(`${KEY.slice(0, 20)}65${KEY.slice(22, 43)}`),
    ],
    [
      "dígito errado",
      "1234",
      `${KEY.slice(0, 43)}${(Number(KEY[43]) + 1) % 10}`,
    ],
    ["número vazio", "", KEY],
    ["número diferente da chave", "1235", KEY],
  ])("recusa %s", (_, number, key) => {
    expect(() => parseInvoice({ number, key }, at)).toThrow(OrderError);
  });

  it("qualquer alteração de um dígito invalida a chave", () => {
    // Vale quando o dígito não é 0 (restos 0 e 1 viram ambos 0)
    expect(KEY[43]).not.toBe("0");
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: 42 }),
        fc.integer({ min: 1, max: 9 }),
        (position, delta) => {
          const digit = (Number(KEY[position]) + delta) % 10;
          const changed =
            KEY.slice(0, position) + digit + KEY.slice(position + 1);
          expect(accessKeyCheckDigit(changed.slice(0, 43))).not.toBe(
            Number(KEY[43]),
          );
        },
      ),
    );
  });
});

describe("formatAccessKey", () => {
  it("agrupa em blocos de 4", () => {
    expect(formatAccessKey(KEY).split(" ")).toHaveLength(11);
  });
});
