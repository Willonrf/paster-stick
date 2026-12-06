import { describe, expect, it } from "vitest";
import { hashPassword, verifyPassword } from "./password";

describe("senha", () => {
  it("usa Argon2id e confere a senha", async () => {
    const digest = await hashPassword("adesivo-holografico");
    expect(digest).toMatch(/^\$argon2id\$/);
    expect(
      await verifyPassword({ hash: digest, password: "adesivo-holografico" }),
    ).toBe(true);
    expect(await verifyPassword({ hash: digest, password: "outra" })).toBe(
      false,
    );
  });

  it("trata hash inválido como senha errada", async () => {
    expect(await verifyPassword({ hash: "lixo", password: "x" })).toBe(false);
  });
});
