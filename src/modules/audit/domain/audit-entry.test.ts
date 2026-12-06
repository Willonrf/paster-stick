import { describe, expect, it } from "vitest";
import { assertAuditEntry } from "./audit-entry";

const entry = {
  actorId: "u1",
  action: "identity.papeis_alterados",
  entityType: "user",
  entityId: "u2",
};

describe("assertAuditEntry", () => {
  it("aceita uma entrada válida", () => {
    expect(assertAuditEntry(entry)).toBe(entry);
  });

  it("exige ação no formato contexto.acao", () => {
    expect(() => assertAuditEntry({ ...entry, action: "Alterou" })).toThrow(
      "Ação de auditoria inválida",
    );
  });

  it("exige a entidade", () => {
    expect(() => assertAuditEntry({ ...entry, entityId: "" })).toThrow(
      "entityType e entityId",
    );
  });
});
