import { describe, expect, it } from "vitest";
import { hasAnyRole, isStaff, parseRoles } from "./roles";

describe("parseRoles", () => {
  it("aceita array, JSON e descarta lixo", () => {
    expect(parseRoles(["CLIENTE", "ADMIN", "ADMIN", "DONO"])).toEqual([
      "CLIENTE",
      "ADMIN",
    ]);
    expect(parseRoles('["ARTISTA"]')).toEqual(["ARTISTA"]);
    expect(parseRoles("não é json")).toEqual([]);
    expect(parseRoles(null)).toEqual([]);
  });
});

describe("papéis", () => {
  it("identifica a equipe", () => {
    expect(isStaff({ roles: ["OPERADOR_PRODUCAO"] })).toBe(true);
    expect(isStaff({ roles: ["CLIENTE", "ARTISTA"] })).toBe(false);
    expect(hasAnyRole({ roles: ["ARTISTA"] }, ["ADMIN", "ARTISTA"])).toBe(true);
  });
});
