import { describe, expect, it } from "vitest";
import {
  AccessDeniedError,
  areaFromPath,
  authorize,
  decideAccess,
  type Area,
} from "./access";
import type { CurrentUser, Role } from "./roles";

const user = (roles: Role[], twoFactorEnabled = false): CurrentUser => ({
  id: "u1",
  email: "u@exemplo.com",
  name: "U",
  roles,
  twoFactorEnabled,
});

describe("areaFromPath", () => {
  it.each([
    ["/clientzone/conta", "conta"],
    ["/clientzone/conta/pedidos/1", "conta"],
    ["/creatorzone", "creatorzone"],
    ["/creatorzone/artes", "creatorzone"],
    ["/adm", "adm"],
    ["/adm/pedidos", "adm"],
    ["/clientzone", null],
    ["/clientzone/produtos", null],
    ["/admin", null],
    ["/creatorzone-falso", null],
    ["/", null],
  ])("%s → %s", (path, area) => {
    expect(areaFromPath(path)).toBe(area);
  });
});

describe("decideAccess", () => {
  const cases: [Area, CurrentUser | null, string][] = [
    ["conta", null, "login"],
    ["conta", user(["CLIENTE"]), "ok"],
    ["creatorzone", user(["CLIENTE"]), "forbidden"],
    ["creatorzone", user(["CLIENTE", "ARTISTA"]), "ok"],
    ["adm", user(["ARTISTA"], true), "forbidden"],
    ["adm", user(["ADMIN"]), "two-factor"],
    ["adm", user(["ADMIN"], true), "ok"],
    ["adm", user(["OPERADOR_PRODUCAO"], true), "ok"],
    ["creatorzone", null, "login"],
  ];

  it.each(cases)("%s com %j → %s", (area, u, expected) => {
    const decision = decideAccess(area, u);
    expect(decision.allowed ? "ok" : decision.reason).toBe(expected);
  });
});

describe("authorize", () => {
  it("por área", () => {
    const admin = user(["ADMIN"], true);
    expect(authorize(admin, "adm")).toBe(admin);
    expect(() => authorize(user(["CLIENTE"]), "adm")).toThrow(
      new AccessDeniedError("forbidden"),
    );
    expect(() => authorize(null, "conta")).toThrow(AccessDeniedError);
  });

  it("por papéis", () => {
    expect(authorize(user(["ARTISTA"]), ["ARTISTA"]).roles).toEqual([
      "ARTISTA",
    ]);
    expect(() => authorize(user(["CLIENTE"]), ["ADMIN"])).toThrow(
      "Acesso negado: forbidden",
    );
  });

  it("papéis da equipe exigem 2FA", () => {
    expect(() => authorize(user(["ADMIN"]), ["ADMIN"])).toThrow(
      "Acesso negado: two-factor",
    );
    expect(authorize(user(["ADMIN"], true), ["ADMIN"]).id).toBe("u1");
  });
});
