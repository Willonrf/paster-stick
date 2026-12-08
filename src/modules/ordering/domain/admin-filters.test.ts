import { describe, expect, it } from "vitest";
import {
  adminOrderSearchParams,
  orderNumberQuery,
  parseAdminOrderFilters,
} from "./admin-filters";

describe("parseAdminOrderFilters", () => {
  it("lê status, busca e página válidos", () => {
    expect(
      parseAdminOrderFilters({ status: "PAGO", q: "  ana ", pagina: "3" }),
    ).toEqual({ status: "PAGO", query: "ana", page: 3 });
  });

  it("ignora valores fora do esperado", () => {
    expect(
      parseAdminOrderFilters({
        status: "QUALQUER",
        q: ["x".repeat(200), "y"],
        pagina: "-1",
      }),
    ).toEqual({ status: null, query: "x".repeat(100), page: 1 });
    expect(parseAdminOrderFilters({ pagina: "1.5" }).page).toBe(1);
  });
});

describe("adminOrderSearchParams", () => {
  it("volta para a URL só com o que foi filtrado", () => {
    expect(adminOrderSearchParams({})).toBe("");
    expect(
      adminOrderSearchParams({ status: "PAGO", query: "#1001", page: 2 }),
    ).toBe("?status=PAGO&q=%231001&pagina=2");
    expect(adminOrderSearchParams({ page: 1 })).toBe("");
  });
});

describe("orderNumberQuery", () => {
  it.each([
    ["#1001", 1001],
    ["1002", 1002],
    [" #7 ", 7],
    ["ana@exemplo.com", null],
    ["#10a", null],
    ["", null],
  ])("%s → %s", (query, expected) => {
    expect(orderNumberQuery(query)).toBe(expected);
  });
});
