import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MAX_LINES,
  MAX_LINE_QUANTITY,
  addLine,
  mergeLines,
  setLineQuantity,
  totalQuantity,
  type CartLine,
} from "./cart";

describe("carrinho", () => {
  it("adiciona, soma e altera quantidades", () => {
    let lines = addLine([], "A", 2);
    lines = addLine(lines, "B", 1);
    lines = addLine(lines, "A", 3);
    expect(lines).toEqual([
      { sku: "A", quantity: 5 },
      { sku: "B", quantity: 1 },
    ]);
    expect(setLineQuantity(lines, "B", 4)[1].quantity).toBe(4);
    expect(setLineQuantity(lines, "A", 0)).toEqual([{ sku: "B", quantity: 1 }]);
    expect(totalQuantity(lines)).toBe(6);
  });

  it("recusa quantidades inválidas", () => {
    expect(() => addLine([], "A", 0)).toThrow("inválida");
    expect(() => setLineQuantity([], "A", -1)).toThrow("inválida");
    expect(() => setLineQuantity([], "A", 1.5)).toThrow("inválida");
    expect(() => addLine([{ sku: "A", quantity: 999 }], "A", 1)).toThrow(
      "999 unidades",
    );
  });

  it("limita o número de itens diferentes", () => {
    const full = Array.from({ length: MAX_LINES }, (_, i) => ({
      sku: `S${i}`,
      quantity: 1,
    }));
    expect(() => addLine(full, "NOVO", 1)).toThrow("até 50 itens");
    expect(addLine(full, "S0", 1)[0].quantity).toBe(2);
  });

  it("mescla o anônimo na conta somando sem passar dos limites", () => {
    expect(
      mergeLines(
        [{ sku: "A", quantity: 990 }],
        [
          { sku: "A", quantity: 20 },
          { sku: "B", quantity: 2 },
        ],
      ),
    ).toEqual([
      { sku: "A", quantity: 999 },
      { sku: "B", quantity: 2 },
    ]);
  });

  it("a mescla preserva itens e respeita limites (propriedade)", () => {
    const lines = fc
      .uniqueArray(
        fc.record({
          sku: fc.constantFrom(
            ...Array.from({ length: 60 }, (_, i) => `S${i}`),
          ),
          quantity: fc.integer({ min: 1, max: MAX_LINE_QUANTITY }),
        }),
        { selector: (l) => l.sku, maxLength: MAX_LINES },
      )
      .map((l): CartLine[] => l);
    fc.assert(
      fc.property(lines, lines, (account, anonymous) => {
        const merged = mergeLines(account, anonymous);
        expect(merged.length).toBeLessThanOrEqual(MAX_LINES);
        expect(new Set(merged.map((l) => l.sku)).size).toBe(merged.length);
        for (const line of merged) {
          expect(line.quantity).toBeGreaterThanOrEqual(1);
          expect(line.quantity).toBeLessThanOrEqual(MAX_LINE_QUANTITY);
        }
        // nada da conta se perde
        for (const line of account) {
          expect(
            merged.find((l) => l.sku === line.sku)!.quantity,
          ).toBeGreaterThanOrEqual(line.quantity);
        }
      }),
    );
  });
});
