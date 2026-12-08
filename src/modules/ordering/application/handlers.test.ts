import { describe, expect, it, vi } from "vitest";
import type { EntityManager } from "typeorm";
import type { Order } from "../domain/order";
import type { OrderStatus } from "../domain/status";
import { makeOrderingHandlers } from "./handlers";
import type { OrderRepository } from "./ports";

const order = (status: OrderStatus, paymentId: string | null = "pag-1") =>
  ({ id: "pedido-1", number: 1001, status, paymentId }) as Order;

function refundedHandler(found: Order) {
  const repository = {
    find: vi.fn(async () => found),
  } as unknown as OrderRepository;
  const handler = makeOrderingHandlers({
    repository,
    events: { publish: vi.fn() },
  }).find((h) => h.name === "ordering.pagamento_reembolsado")!;
  return (paymentId = "pag-1") =>
    handler.handle(
      {
        id: "evento",
        type: "pagamento.reembolsado",
        version: 1,
        occurredAt: new Date(),
        aggregateId: paymentId,
        payload: {
          paymentId,
          orderId: "pedido-1",
          amountCents: 1994,
          status: "REEMBOLSADO",
        },
      } as never,
      {} as EntityManager,
    );
}

describe("ordering.pagamento_reembolsado", () => {
  it("pedido já cancelado ou reembolsado: nada muda", async () => {
    await expect(
      refundedHandler(order("CANCELADO"))(),
    ).resolves.toBeUndefined();
    await expect(
      refundedHandler(order("REEMBOLSADO"))(),
    ).resolves.toBeUndefined();
  });

  it("devolução de outro pagamento vai para a dead letter", async () => {
    await expect(refundedHandler(order("PAGO"))("pag-2")).rejects.toThrow(
      "não é o que pagou",
    );
  });

  it("depois da impressão não há transição: a equipe decide", async () => {
    await expect(refundedHandler(order("ENVIADO"))()).rejects.toThrow(
      "com o pedido em ENVIADO",
    );
  });
});
