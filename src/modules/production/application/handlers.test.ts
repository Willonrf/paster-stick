import type { EntityManager } from "typeorm";
import { describe, expect, it } from "vitest";
import type { DomainEvent } from "@/shared/events";
import { makeProductionHandlers } from "./handlers";
import type { NewPrintJob, PrintJobRepository } from "./ports";

function setup() {
  const inserted: NewPrintJob[] = [];
  const repository = {
    insertMany: async (_: EntityManager, jobs: NewPrintJob[]) => {
      inserted.push(...jobs);
      return jobs.length;
    },
  } as unknown as PrintJobRepository;
  const [create] = makeProductionHandlers({ repository });
  const faturado = (version: number, format?: string) =>
    create.handle(
      {
        id: "evento-1",
        type: "pedido.faturado",
        version,
        occurredAt: new Date(),
        aggregateId: "pedido-1",
        payload: {
          orderId: "pedido-1",
          number: 1001,
          items: [
            {
              sku: "PS-PIZZA-8x8-VB",
              productName: "Pizza",
              ...(format && { format }),
              size: "8x8",
              material: "VINIL_BRILHO",
              quantity: 3,
            },
          ],
        },
      } as DomainEvent<never>,
      {} as EntityManager,
    );
  return { inserted, faturado };
}

describe("pedido.faturado → trabalhos de impressão", () => {
  it("v2 leva o formato do item", async () => {
    const { inserted, faturado } = setup();
    await faturado(2, "REDONDO");
    expect(inserted).toEqual([
      expect.objectContaining({ position: 0, format: "REDONDO", size: "8x8" }),
    ]);
  });

  it("v1 (antes do formato) vira quadrado; versão desconhecida falha", async () => {
    const { inserted, faturado } = setup();
    await faturado(1);
    expect(inserted[0].format).toBe("QUADRADO");
    await expect(faturado(3, "REDONDO")).rejects.toThrow("v3 não suportado");
  });
});
