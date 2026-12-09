import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  MIN_PAYOUT_CENTS,
  balanceOf,
  brasiliaToday,
  creditsForOrder,
  parsePayout,
  payoutEntry,
  releaseDate,
  releaseEntries,
  reversalEntries,
  type InvoicedItem,
  type LedgerEntry,
  type NewEntry,
} from "./ledger";

let seq = 0;
const stored = (entries: NewEntry[]): LedgerEntry[] =>
  entries.map((entry) => ({
    ...entry,
    id: `l-${++seq}`,
    createdAt: new Date(),
  }));

const item = (overrides: Partial<InvoicedItem> = {}): InvoicedItem => ({
  productId: "produto-1",
  productName: "Lua",
  quantity: 2,
  totalCents: 3_000,
  artistId: "artista-1",
  commissionBps: 2_000,
  ...overrides,
});

const order = (items: InvoicedItem[]) => ({
  orderId: "pedido-1",
  number: 1001,
  items,
});

describe("crédito da venda (pedido.faturado)", () => {
  it("um crédito pendente por item com artista, com a comissão gravada na venda", () => {
    const credits = creditsForOrder(
      order([
        item(),
        item({ artistId: null, commissionBps: null }),
        item({ artistId: "artista-2", commissionBps: 1_750, totalCents: 999 }),
      ]),
    );
    expect(credits).toEqual([
      expect.objectContaining({
        artistId: "artista-1",
        type: "CREDITO_PENDENTE",
        pendingCents: 600,
        availableCents: 0,
        itemPosition: 0,
        productId: "produto-1",
        quantity: 2,
        description: "Pedido #1001 · Lua × 2",
      }),
      expect.objectContaining({
        artistId: "artista-2",
        pendingCents: 175,
        itemPosition: 2,
      }),
    ]);
  });

  it("comissão zero (ou item de graça) não gera lançamento", () => {
    expect(
      creditsForOrder(
        order([item({ commissionBps: 0 }), item({ totalCents: 0 })]),
      ),
    ).toEqual([]);
  });
});

describe("liberação e estorno", () => {
  it("libera o pendente no disponível só uma vez", () => {
    const entries = stored(creditsForOrder(order([item(), item()])));
    const released = stored(releaseEntries(entries));
    expect(balanceOf([...entries, ...released])).toEqual({
      pendingCents: 0,
      availableCents: 1_200,
      paidCents: 0,
    });
    expect(releaseEntries([...entries, ...released])).toEqual([]);
  });

  it("estorno antes da liberação sai do pendente; o item estornado não libera", () => {
    const entries = stored(creditsForOrder(order([item()])));
    const reversed = stored(reversalEntries(entries, "cancelado"));
    expect(reversed[0]).toMatchObject({
      type: "ESTORNO",
      pendingCents: -600,
      availableCents: 0,
      description: "Pedido #1001 cancelado",
    });
    const all = [...entries, ...reversed];
    expect(balanceOf(all)).toMatchObject({
      pendingCents: 0,
      availableCents: 0,
    });
    expect(releaseEntries(all)).toEqual([]);
    expect(reversalEntries(all, "cancelado")).toEqual([]);
  });

  it("estorno depois da liberação sai do disponível (pode ficar negativo)", () => {
    const credits = stored(creditsForOrder(order([item()])));
    const released = stored(releaseEntries(credits));
    const reversed = reversalEntries([...credits, ...released], "reembolsado");
    expect(reversed[0]).toMatchObject({
      pendingCents: 0,
      availableCents: -600,
    });
  });

  it("propriedade: saldo nunca fica pendente negativo e a soma fecha com os créditos", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            totalCents: fc.integer({ min: 0, max: 1_000_000 }),
            commissionBps: fc.integer({ min: 0, max: 10_000 }),
          }),
          { minLength: 1, maxLength: 8 },
        ),
        fc.array(fc.constantFrom("liberar", "estornar"), { maxLength: 4 }),
        (items, steps) => {
          const entries = stored(
            creditsForOrder(order(items.map((i) => item(i)))),
          );
          const credited = balanceOf(entries).pendingCents;
          let reversed = false;
          for (const step of steps) {
            const next =
              step === "liberar"
                ? releaseEntries(entries)
                : reversalEntries(entries, "cancelado");
            if (step === "estornar" && next.length > 0) reversed = true;
            entries.push(...stored(next));
          }
          const balance = balanceOf(entries);
          expect(balance.pendingCents).toBeGreaterThanOrEqual(0);
          expect(balance.pendingCents + balance.availableCents).toBe(
            reversed ? 0 : credited,
          );
        },
      ),
    );
  });

  it("o prazo termina 7 dias depois da entrega", () => {
    expect(releaseDate(new Date("2026-12-01T15:00:00Z")).toISOString()).toBe(
      "2026-12-08T15:00:00.000Z",
    );
  });
});

describe("repasse", () => {
  const now = new Date("2026-12-09T01:00:00Z"); // 08/12 22h em Brasília
  const valid = {
    amountCents: 5_000,
    paidOn: "2026-12-08",
    reference: " E2E 123 ",
  };

  it("aceita do mínimo até o disponível e gera o lançamento REPASSE", () => {
    const payout = parsePayout(valid, 5_000, now);
    expect(payout).toEqual({
      amountCents: 5_000,
      paidOn: "2026-12-08",
      reference: "E2E 123",
    });
    const entry = payoutEntry("artista-1", "repasse-1", payout);
    expect(entry).toMatchObject({ type: "REPASSE", availableCents: -5_000 });
    expect(balanceOf(stored([entry]))).toEqual({
      pendingCents: 0,
      availableCents: -5_000,
      paidCents: 5_000,
    });
  });

  it.each([
    [{ amountCents: MIN_PAYOUT_CENTS - 1 }, "mínimo"],
    [{ amountCents: 10.5 }, "mínimo"],
    [{ amountCents: 6_000 }, "maior que o saldo"],
    [{ paidOn: "2026-02-30" }, "data do Pix"],
    [{ paidOn: "08/12/2026" }, "data do Pix"],
    [{ paidOn: "2026-12-09" }, "futuro"],
    [{ reference: "ab" }, "identificador"],
  ])("recusa %o", (change, message) => {
    expect(() => parsePayout({ ...valid, ...change }, 5_000, now)).toThrow(
      message,
    );
  });

  it("dia de hoje em Brasília", () => {
    expect(brasiliaToday(now)).toBe("2026-12-08");
    expect(brasiliaToday(new Date("2026-12-09T03:00:00Z"))).toBe("2026-12-09");
  });
});
