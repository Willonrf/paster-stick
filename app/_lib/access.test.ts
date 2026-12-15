import { describe, expect, it } from "vitest";
import { deniedDestination, safeNext } from "./access";

describe("safeNext", () => {
  it.each([
    ["/adm/pedidos", "/adm/pedidos"],
    ["https://golpe.com", "/conta"],
    ["//golpe.com", "/conta"],
    ["/\\golpe.com", "/conta"],
    [undefined, "/conta"],
  ])("%s → %s", (value, expected) => {
    expect(safeNext(value)).toBe(expected);
  });
});

describe("deniedDestination", () => {
  it("leva ao login, ao 2FA ou ao acesso negado", () => {
    expect(deniedDestination("login", "/adm?x=1")).toBe(
      "/entrar?proximo=%2Fadm%3Fx%3D1",
    );
    expect(deniedDestination("two-factor", "/adm")).toBe(
      "/conta/seguranca?proximo=%2Fadm",
    );
    expect(deniedDestination("forbidden", "/adm")).toBe("/acesso-negado");
  });
});
