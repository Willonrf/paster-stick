import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { OrderError } from "./errors";
import {
  assertNewOrder,
  formatOrderNumber,
  isPayable,
  paymentDeadline,
  transition,
  type NewOrder,
  type Order,
  type OrderItem,
} from "./order";

const item = (overrides: Partial<OrderItem> = {}): OrderItem => ({
  sku: "PS-PIZZA-8x8-VB",
  productId: "00000000-0000-0000-0000-000000000001",
  productName: "Pizza",
  format: "QUADRADO",
  size: "8x8",
  material: "VINIL_BRILHO",
  unitPriceCents: 1000,
  quantity: 2,
  discountCents: 0,
  totalCents: 2000,
  artistId: null,
  commissionBps: null,
  ...overrides,
});

const draft = (overrides: Partial<NewOrder> = {}): NewOrder => ({
  customerId: "cliente-1",
  customerEmail: "ana@exemplo.com",
  customerName: "Ana",
  buyer: null,
  items: [item()],
  subtotalCents: 2000,
  discountCents: 0,
  shippingCents: 1490,
  totalCents: 3490,
  couponCode: null,
  shippingService: "PAC",
  shippingDays: 5,
  address: {
    recipient: "Ana",
    postalCode: "01310100",
    street: "Avenida Paulista",
    number: "1000",
    complement: null,
    district: "Bela Vista",
    city: "São Paulo",
    state: "SP",
  },
  paymentMethod: "PIX",
  expiresAt: new Date("2026-12-07T12:30:00Z"),
  ...overrides,
});

const order = (overrides: Partial<Order> = {}): Order => ({
  ...draft(),
  id: "pedido-1",
  number: 1001,
  status: "CRIADO",
  paymentId: null,
  paidAt: null,
  invoice: null,
  trackingCode: null,
  createdAt: new Date("2026-12-07T12:00:00Z"),
  version: 1,
  ...overrides,
});

describe("assertNewOrder", () => {
  it("aceita totais consistentes", () => {
    expect(assertNewOrder(draft())).toEqual(draft());
  });

  it("recusa carrinho vazio, item ou total inconsistente", () => {
    expect(() => assertNewOrder(draft({ items: [] }))).toThrow(OrderError);
    expect(() =>
      assertNewOrder(draft({ items: [item({ totalCents: 1999 })] })),
    ).toThrow("Item do pedido inválido");
    expect(() =>
      assertNewOrder(draft({ items: [item({ quantity: 0, totalCents: 0 })] })),
    ).toThrow("Item do pedido inválido");
    expect(() => assertNewOrder(draft({ totalCents: 3491 }))).toThrow(
      "inconsistentes",
    );
    expect(() =>
      assertNewOrder(draft({ shippingCents: -1, totalCents: 1999 })),
    ).toThrow("inconsistentes");
  });

  it("total = itens − descontos + frete para qualquer rateio", () => {
    fc.assert(
      fc.property(
        fc.array(
          fc.record({
            unit: fc.integer({ min: 0, max: 10_000 }),
            quantity: fc.integer({ min: 1, max: 999 }),
            discountPct: fc.integer({ min: 0, max: 90 }),
          }),
          { minLength: 1, maxLength: 10 },
        ),
        fc.integer({ min: 0, max: 50_000 }),
        (lines, shipping) => {
          const items = lines.map(({ unit, quantity, discountPct }) => {
            const gross = unit * quantity;
            const discountCents = Math.floor((gross * discountPct) / 100);
            return item({
              unitPriceCents: unit,
              quantity,
              discountCents,
              totalCents: gross - discountCents,
            });
          });
          const subtotal = items.reduce(
            (s, i) => s + i.unitPriceCents * i.quantity,
            0,
          );
          const discount = items.reduce((s, i) => s + i.discountCents, 0);
          const valid = draft({
            items,
            subtotalCents: subtotal,
            discountCents: discount,
            shippingCents: shipping,
            totalCents: subtotal - discount + shipping,
          });
          expect(assertNewOrder(valid).totalCents).toBeGreaterThanOrEqual(0);
          expect(() =>
            assertNewOrder({ ...valid, totalCents: valid.totalCents + 1 }),
          ).toThrow();
        },
      ),
    );
  });
});

describe("transition", () => {
  it("aplica a transição e descreve a mudança", () => {
    const at = new Date();
    const result = transition(order(), "AGUARDANDO_PAGAMENTO", {
      actorId: null,
      at,
    });
    expect(result.order.status).toBe("AGUARDANDO_PAGAMENTO");
    expect(result.change).toEqual({
      from: "CRIADO",
      to: "AGUARDANDO_PAGAMENTO",
      actorId: null,
      reason: null,
      at,
    });
  });

  it("recusa transição fora da máquina de estados", () => {
    expect(() =>
      transition(order(), "ENVIADO", { actorId: "adm", at: new Date() }),
    ).toThrow("Transição inválida do pedido #1001: CRIADO → ENVIADO.");
  });
});

describe("prazo de pagamento", () => {
  it("vence 30 minutos depois da criação", () => {
    expect(paymentDeadline(new Date("2026-12-07T12:00:00Z"))).toEqual(
      new Date("2026-12-07T12:30:00Z"),
    );
  });

  it("só aceita pagamento aguardando e dentro do prazo", () => {
    const before = new Date("2026-12-07T12:29:59Z");
    expect(isPayable(order(), before)).toBe(true);
    expect(isPayable(order({ status: "AGUARDANDO_PAGAMENTO" }), before)).toBe(
      true,
    );
    expect(isPayable(order(), new Date("2026-12-07T12:30:00Z"))).toBe(false);
    expect(isPayable(order({ status: "PAGO" }), before)).toBe(false);
  });

  it("formata o número do pedido", () => {
    expect(formatOrderNumber(1001)).toBe("#1001");
  });
});
