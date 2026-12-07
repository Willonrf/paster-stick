import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ORDER_STATUSES, canTransition, orderTimeline } from "./status";

describe("máquina de estados do pedido", () => {
  it("segue o caminho feliz até ENTREGUE", () => {
    const path = [
      "CRIADO",
      "AGUARDANDO_PAGAMENTO",
      "PAGO",
      "FATURADO",
      "EM_PRODUCAO",
      "PRONTO_PARA_ENVIO",
      "ENVIADO",
      "ENTREGUE",
    ] as const;
    for (let i = 1; i < path.length; i++) {
      expect(canTransition(path[i - 1], path[i])).toBe(true);
    }
  });

  it("cancela só até FATURADO e reembolsa só pago ou faturado", () => {
    expect(ORDER_STATUSES.filter((s) => canTransition(s, "CANCELADO"))).toEqual(
      ["CRIADO", "AGUARDANDO_PAGAMENTO", "PAGO", "FATURADO"],
    );
    expect(
      ORDER_STATUSES.filter((s) => canTransition(s, "REEMBOLSADO")),
    ).toEqual(["PAGO", "FATURADO"]);
    expect(ORDER_STATUSES.filter((s) => canTransition(s, "EXPIRADO"))).toEqual([
      "CRIADO",
      "AGUARDANDO_PAGAMENTO",
    ]);
  });

  it("estados finais não saem do lugar e nada volta para CRIADO", () => {
    fc.assert(
      fc.property(fc.constantFrom(...ORDER_STATUSES), (to) => {
        for (const end of [
          "ENTREGUE",
          "CANCELADO",
          "EXPIRADO",
          "REEMBOLSADO",
        ] as const) {
          expect(canTransition(end, to)).toBe(false);
        }
        expect(canTransition(to, "CRIADO")).toBe(false);
        expect(canTransition(to, to)).toBe(false);
      }),
    );
  });

  it("nunca pula o pagamento rumo à produção", () => {
    fc.assert(
      fc.property(
        fc.constantFrom("CRIADO", "AGUARDANDO_PAGAMENTO" as const),
        fc.constantFrom(
          "FATURADO",
          "EM_PRODUCAO",
          "PRONTO_PARA_ENVIO",
          "ENVIADO",
          "ENTREGUE",
          "REEMBOLSADO",
        ),
        (from, to) => {
          expect(canTransition(from, to)).toBe(false);
        },
      ),
    );
  });
});

describe("orderTimeline", () => {
  const at = (minute: number) => new Date(Date.UTC(2026, 11, 7, 12, minute));

  it("marca feitas, atual e pendentes no caminho feliz", () => {
    const steps = orderTimeline("PAGO", [
      { to: "CRIADO", at: at(0) },
      { to: "AGUARDANDO_PAGAMENTO", at: at(1) },
      { to: "PAGO", at: at(5) },
    ]);
    expect(steps.map((s) => s.state)).toEqual([
      "done",
      "done",
      "current",
      "pending",
      "pending",
      "pending",
      "pending",
      "pending",
    ]);
    expect(steps[2]).toMatchObject({
      label: "Pagamento confirmado",
      at: at(5),
    });
    expect(steps[3].at).toBeNull();
  });

  it("pedido expirado mostra só o que aconteceu", () => {
    const steps = orderTimeline("EXPIRADO", [
      { to: "CRIADO", at: at(0) },
      { to: "AGUARDANDO_PAGAMENTO", at: at(1) },
      { to: "EXPIRADO", at: at(40) },
    ]);
    expect(steps.map((s) => [s.label, s.state])).toEqual([
      ["Pedido criado", "done"],
      ["Aguardando pagamento", "done"],
      ["Expirado", "current"],
    ]);
  });
});
