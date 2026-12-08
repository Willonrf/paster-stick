import { describe, expect, it } from "vitest";
import {
  isDebitCard,
  maxInstallmentsFor,
  rejectionMessage,
  splitName,
  statusEvent,
} from "./payment";

describe("cartão de débito", () => {
  it("usa o tipo informado pelo Brick e, sem ele, o prefixo deb", () => {
    expect(isDebitCard("visa", "debit_card")).toBe(true);
    expect(isDebitCard("debvisa", "credit_card")).toBe(false);
    expect(isDebitCard("debelo")).toBe(true);
    expect(isDebitCard("master", null)).toBe(false);
  });

  it("débito só à vista; crédito em até 3 vezes", () => {
    expect(maxInstallmentsFor(true)).toBe(1);
    expect(maxInstallmentsFor(false)).toBe(3);
  });
});

describe("statusEvent", () => {
  it("publica aprovado e recusado só quando o status muda", () => {
    expect(statusEvent(null, "APROVADO")).toBe("pagamento.aprovado");
    expect(statusEvent("PENDENTE", "APROVADO")).toBe("pagamento.aprovado");
    expect(statusEvent("APROVADO", "APROVADO")).toBeNull();
    expect(statusEvent(null, "RECUSADO")).toBe("pagamento.recusado");
    expect(statusEvent("PENDENTE", "CANCELADO")).toBe("pagamento.recusado");
    expect(statusEvent(null, "PENDENTE")).toBeNull();
  });

  it("reembolso e chargeback de aprovado publicam pagamento.reembolsado", () => {
    expect(statusEvent("APROVADO", "REEMBOLSADO")).toBe(
      "pagamento.reembolsado",
    );
    expect(statusEvent("APROVADO", "ESTORNADO")).toBe("pagamento.reembolsado");
    // Sem aprovação antes não há o que devolver ao pedido
    expect(statusEvent(null, "REEMBOLSADO")).toBeNull();
    expect(statusEvent("REEMBOLSADO", "ESTORNADO")).toBeNull();
    expect(statusEvent("APROVADO", "CANCELADO")).toBeNull();
  });
});

describe("rejectionMessage", () => {
  it("explica o motivo da recusa em pt-BR", () => {
    // status_detail gravados no sandbox (titulares FUND, SECU/EXPI e OTHE)
    expect(rejectionMessage("insufficient_amount")).toContain("sem limite");
    expect(rejectionMessage("bad_filled_card_data")).toContain(
      "Confira os dados",
    );
    expect(rejectionMessage("rejected_by_issuer")).toContain(
      "Tente outro cartão",
    );
    expect(rejectionMessage(null)).toContain("Tente outro cartão");
    // Pix ou cartão recusado pelo antifraude: não culpa o cartão
    expect(rejectionMessage("high_risk")).toContain("análise de segurança");
  });
});

describe("splitName", () => {
  it("separa o primeiro nome do resto", () => {
    expect(splitName("  Ana  Clara Souza ")).toEqual({
      firstName: "Ana",
      lastName: "Clara Souza",
    });
    expect(splitName("Ana")).toEqual({ firstName: "Ana", lastName: "" });
  });
});
