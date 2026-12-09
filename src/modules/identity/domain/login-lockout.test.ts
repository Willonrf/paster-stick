import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  FREE_ATTEMPTS,
  MAX_LOCK_SECONDS,
  lockSecondsAfter,
  lockedMessage,
} from "./login-lockout";

describe("bloqueio progressivo do login", () => {
  it("as primeiras falhas passam, depois dobra até 1 h", () => {
    expect(lockSecondsAfter(0)).toBe(0);
    expect(lockSecondsAfter(FREE_ATTEMPTS - 1)).toBe(0);
    expect(lockSecondsAfter(FREE_ATTEMPTS)).toBe(60);
    expect(lockSecondsAfter(FREE_ATTEMPTS + 1)).toBe(120);
    expect(lockSecondsAfter(FREE_ATTEMPTS + 3)).toBe(480);
    expect(lockSecondsAfter(FREE_ATTEMPTS + 50)).toBe(MAX_LOCK_SECONDS);
  });

  it("nunca diminui com mais falhas", () => {
    fc.assert(
      fc.property(fc.nat(200), (n) => {
        expect(lockSecondsAfter(n + 1)).toBeGreaterThanOrEqual(
          lockSecondsAfter(n),
        );
      }),
    );
  });

  it("mensagem com os minutos restantes, arredondados para cima", () => {
    const now = new Date("2026-12-09T12:00:00Z");
    expect(lockedMessage(new Date("2026-12-09T12:01:30Z"), now)).toContain(
      "2 min",
    );
    expect(lockedMessage(new Date("2026-12-09T12:00:01Z"), now)).toContain(
      "1 min",
    );
  });
});
