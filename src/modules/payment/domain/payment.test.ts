import { describe, expect, it } from "vitest";
import {
  isDebitCard,
  DEFAULT_INSTALLMENT_SETTINGS,
  assertInstallmentSettings,
  installmentsAllowed,
  installmentsLabel,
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

  it("débito só à vista; crédito até o máximo, sem parcela abaixo do mínimo", () => {
    const rule = DEFAULT_INSTALLMENT_SETTINGS;
    expect(installmentsAllowed(rule, 10_000, true)).toBe(1);
    expect(installmentsAllowed(rule, 10_000)).toBe(3);
    const withMinimum = { maxInstallments: 6, minInstallmentCents: 2000 };
    expect(installmentsAllowed(withMinimum, 10_000)).toBe(5); // R$ 100 / R$ 20
    expect(installmentsAllowed(withMinimum, 50_000)).toBe(6);
    expect(installmentsAllowed(withMinimum, 1500)).toBe(1); // abaixo do mínimo: à vista
    expect(installmentsLabel(rule)).toBe("em até 3 vezes");
    expect(installmentsLabel({ ...rule, maxInstallments: 1 })).toBe("à vista");
  });

  it("a regra fica entre 1 e 12 vezes, com mínimo positivo ou sem mínimo", () => {
    expect(() =>
      assertInstallmentSettings({
        maxInstallments: 12,
        minInstallmentCents: null,
      }),
    ).not.toThrow();
    expect(() =>
      assertInstallmentSettings({
        maxInstallments: 13,
        minInstallmentCents: null,
      }),
    ).toThrow("1 a 12");
    expect(() =>
      assertInstallmentSettings({
        maxInstallments: 0,
        minInstallmentCents: null,
      }),
    ).toThrow("1 a 12");
    expect(() =>
      assertInstallmentSettings({ maxInstallments: 3, minInstallmentCents: 0 }),
    ).toThrow("parcela mínima");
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
