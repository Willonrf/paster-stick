import { describe, expect, it } from "vitest";
import {
  AccessDeniedError,
  ReauthenticationRequiredError,
  areaFromPath,
  authorize,
  decideAccess,
  requireRecentLogin,
  staffSessionExpired,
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

describe("login recente e sessão da equipe", () => {
  const now = new Date("2026-12-09T12:00:00Z");
  const staff = {
    id: "a",
    email: "a@exemplo.com",
    name: "A",
    roles: ["ADMIN" as const],
    twoFactorEnabled: true,
  };

  it("ação sensível exige login de até 15 min", () => {
    const at = (minutes: number) => ({
      ...staff,
      authenticatedAt: new Date(now.getTime() - minutes * 60_000),
    });
    expect(() => requireRecentLogin(at(15), now)).not.toThrow();
    expect(() => requireRecentLogin(at(16), now)).toThrow(
      ReauthenticationRequiredError,
    );
    expect(() => requireRecentLogin(staff, now)).toThrow(
      ReauthenticationRequiredError,
    );
  });

  it("só a sessão da equipe vence em 12 h", () => {
    const opened = new Date(now.getTime() - 13 * 3_600_000);
    expect(staffSessionExpired(staff, opened, now)).toBe(true);
    expect(
      staffSessionExpired({ ...staff, roles: ["CLIENTE"] }, opened, now),
    ).toBe(false);
    expect(
      staffSessionExpired(staff, new Date(now.getTime() - 11 * 3_600_000), now),
    ).toBe(false);
  });
});
