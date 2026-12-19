import { describe, expect, it } from "vitest";
import {
  formatProtocol,
  nextStatus,
  parseProtocol,
  responseDeadline,
  TICKET_STATUSES,
  urgency,
  withdrawalOpen,
  type TicketAction,
} from "./ticket";

const DAY = 24 * 60 * 60 * 1000;
const now = new Date("2026-12-19T12:00:00Z");
const ago = (days: number) => new Date(now.getTime() - days * DAY);

describe("status do chamado", () => {
  it.each([
    ["ABERTO", "assumir", "EM_ATENDIMENTO"],
    ["ABERTO", "responder", "RESPONDIDO"],
    ["EM_ATENDIMENTO", "responder", "RESPONDIDO"],
    ["RESPONDIDO", "responder", "RESPONDIDO"],
    ["RESPONDIDO", "cliente", "ABERTO"],
    ["EM_ATENDIMENTO", "cliente", "EM_ATENDIMENTO"],
    ["ABERTO", "cliente", "ABERTO"],
    ["RESPONDIDO", "encerrar", "ENCERRADO"],
    ["ABERTO", "encerrar", "ENCERRADO"],
  ] as const)("%s + %s → %s", (from, action, to) => {
    expect(nextStatus(from, action)).toBe(to);
  });

  it("só assume chamado aberto", () => {
    expect(() => nextStatus("RESPONDIDO", "assumir")).toThrow(
      "Só um chamado aberto pode ser assumido.",
    );
  });

  it("encerrado não muda mais", () => {
    for (const action of [
      "assumir",
      "responder",
      "encerrar",
      "cliente",
    ] as TicketAction[]) {
      expect(() => nextStatus("ENCERRADO", action)).toThrow(/encerrado/);
    }
    expect(TICKET_STATUSES).toContain("ENCERRADO");
  });
});

describe("prazo de resposta (5 dias, aviso no 4º)", () => {
  it.each([
    [ago(1), "no_prazo"],
    [ago(4), "alerta"],
    [ago(4.9), "alerta"],
    [ago(5), "vencido"],
  ] as const)("esperando desde %s → %s", (since, expected) => {
    expect(urgency({ status: "ABERTO", awaitingSince: since }, now)).toBe(
      expected,
    );
    expect(
      urgency({ status: "EM_ATENDIMENTO", awaitingSince: since }, now),
    ).toBe(expected);
  });

  it("não corre quando o chamado não espera a equipe", () => {
    expect(urgency({ status: "RESPONDIDO", awaitingSince: ago(9) }, now)).toBe(
      null,
    );
    expect(urgency({ status: "ENCERRADO", awaitingSince: null }, now)).toBe(
      null,
    );
    expect(urgency({ status: "ABERTO", awaitingSince: null }, now)).toBe(null);
  });

  it("vence 5 dias depois", () => {
    expect(responseDeadline(ago(5))).toEqual(now);
  });
});

describe("arrependimento (7 dias depois do recebimento)", () => {
  it("vale até o 7º dia", () => {
    expect(withdrawalOpen(ago(7), now)).toBe(true);
    expect(withdrawalOpen(ago(7.01), now)).toBe(false);
    expect(withdrawalOpen(null, now)).toBe(false);
  });
});

describe("protocolo", () => {
  it("formata e lê", () => {
    expect(formatProtocol(1001)).toBe("#A1001");
    expect(parseProtocol("#A1001")).toBe(1001);
    expect(parseProtocol("a1002")).toBe(1002);
    expect(parseProtocol(" 1003 ")).toBe(1003);
    expect(parseProtocol("B1001")).toBe(null);
    expect(parseProtocol("")).toBe(null);
  });
});
