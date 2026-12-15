import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { boardSearchParams, parseBoardFilters } from "./board";
import {
  CAN_FAIL,
  STAGES,
  advance,
  fail,
  nextStage,
  type PrintJob,
} from "./print-job";

const at = new Date("2026-12-08T15:00:00Z");
const ctx = { actorId: "operador", at };
const job = (overrides: Partial<PrintJob> = {}): PrintJob => ({
  id: "job-1",
  orderId: "pedido-1",
  orderNumber: 1001,
  sku: "PS-PIZZA-8-VB",
  productName: "Pizza",
  format: "QUADRADO",
  size: "8",
  material: "VINIL_BRILHO",
  quantity: 10,
  stage: "NA_FILA",
  failureCount: 0,
  lastFailureReason: null,
  createdAt: at,
  completedAt: null,
  canceledAt: null,
  batchId: null,
  version: 1,
  ...overrides,
});

describe("advance", () => {
  it("percorre as etapas na ordem até concluir", () => {
    let current = job();
    for (const stage of STAGES.slice(1)) {
      current = advance(current, stage, ctx).job;
    }
    expect(current).toMatchObject({ stage: "CONCLUIDO", completedAt: at });
    expect(nextStage("CONCLUIDO")).toBeNull();
  });

  it("não pula nem volta etapas", () => {
    fc.assert(
      fc.property(
        fc.constantFrom(...STAGES),
        fc.constantFrom(...STAGES),
        (from, to) => {
          const run = () => advance(job({ stage: from }), to, ctx);
          if (nextStage(from) === to) expect(run().job.stage).toBe(to);
          else expect(run).toThrow("recarregue o quadro");
        },
      ),
    );
  });
});

describe("fail", () => {
  it("volta para a fila, conta a falha e guarda o motivo", () => {
    const { job: failed, changes } = fail(
      job({ stage: "IMPRIMINDO", failureCount: 1 }),
      "  Tinta borrada  ",
      ctx,
    );
    expect(failed).toMatchObject({
      stage: "NA_FILA",
      failureCount: 2,
      lastFailureReason: "Tinta borrada",
    });
    expect(changes.map((c) => [c.from, c.to])).toEqual([
      ["IMPRIMINDO", "FALHA"],
      ["FALHA", "NA_FILA"],
    ]);
  });

  it("exige motivo e item em produção", () => {
    expect(() => fail(job({ stage: "IMPRIMINDO" }), " ", ctx)).toThrow(
      "motivo",
    );
    expect(() =>
      fail(job({ stage: "IMPRIMINDO" }), "x".repeat(301), ctx),
    ).toThrow("muito longo");
    for (const stage of STAGES.filter((s) => !CAN_FAIL.includes(s))) {
      expect(() => fail(job({ stage }), "Papel enroscou", ctx)).toThrow(
        "Só registra falha",
      );
    }
  });
});

describe("filtros do quadro", () => {
  it("aceita só códigos simples e volta para a URL", () => {
    const filters = parseBoardFilters({
      material: "HOLOGRAFICO",
      tamanho: ["12", "5"],
    });
    expect(filters).toEqual({ material: "HOLOGRAFICO", size: "12" });
    expect(boardSearchParams(filters)).toBe("?material=HOLOGRAFICO&tamanho=12");
    expect(parseBoardFilters({ material: "x'; drop", tamanho: "" })).toEqual({
      material: null,
      size: null,
    });
    expect(boardSearchParams({ material: null, size: null })).toBe("");
  });
});

describe("item de pedido cancelado", () => {
  it("não avança nem registra falha", () => {
    const canceled = job({ stage: "IMPRIMINDO", canceledAt: at });
    expect(() => advance(canceled, "CORTE_E_ACABAMENTO", ctx)).toThrow(
      "Pedido cancelado",
    );
    expect(() => fail(canceled, "Cor errada", ctx)).toThrow("Pedido cancelado");
  });
});
