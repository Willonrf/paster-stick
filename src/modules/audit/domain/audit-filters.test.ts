import { describe, expect, it } from "vitest";
import {
  actionLabel,
  auditSearchParams,
  parseAuditFilters,
} from "./audit-filters";

describe("parseAuditFilters", () => {
  it("lê contexto, busca e página", () => {
    expect(
      parseAuditFilters({
        contexto: "ordering",
        busca: "  cancelado ",
        pagina: "3",
      }),
    ).toEqual({ context: "ordering", search: "cancelado", page: 3 });
  });

  it("ignora valores inválidos", () => {
    expect(
      parseAuditFilters({ contexto: "x' OR 1=1", busca: "", pagina: "-2" }),
    ).toEqual({ context: null, search: null, page: 1 });
    expect(parseAuditFilters({ pagina: "abc" }).page).toBe(1);
    expect(parseAuditFilters({ pagina: "99999" }).page).toBe(1);
    expect(parseAuditFilters({ busca: "a".repeat(300) }).search).toHaveLength(
      100,
    );
    expect(
      parseAuditFilters({ contexto: ["pricing", "ordering"] }).context,
    ).toBe("pricing");
  });
});

describe("auditSearchParams", () => {
  it("monta a query sem os padrões", () => {
    expect(auditSearchParams({ context: null, search: null, page: 1 })).toBe(
      "",
    );
    expect(
      auditSearchParams({ context: "fila", search: "reembolso", page: 2 }),
    ).toBe("?contexto=fila&busca=reembolso&pagina=2");
  });
});

it("actionLabel deixa a ação legível", () => {
  expect(actionLabel("ordering.pedido_cancelado")).toBe("pedido cancelado");
});
