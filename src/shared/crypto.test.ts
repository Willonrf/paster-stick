import { randomBytes } from "node:crypto";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { fieldCipherFromEnv, makeFieldCipher } from "./crypto";

const cipher = makeFieldCipher(randomBytes(32));

describe("cifra de coluna", () => {
  it("decifra o que cifrou, com o mesmo contexto", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (plain, context) => {
        expect(cipher.decrypt(cipher.encrypt(plain, context), context)).toBe(
          plain,
        );
      }),
    );
  });

  it("não guarda o texto e não repete o cifrado", () => {
    const a = cipher.encrypt("529.982.247-25", "artist:1");
    const b = cipher.encrypt("529.982.247-25", "artist:1");
    expect(a).not.toBe(b);
    expect(a).not.toContain("529");
    expect(a.startsWith("v1.")).toBe(true);
  });

  it("recusa outro contexto, outra chave e cifrado adulterado", () => {
    const token = cipher.encrypt("chave-pix", "artist:1");
    expect(() => cipher.decrypt(token, "artist:2")).toThrow();
    expect(() =>
      makeFieldCipher(randomBytes(32)).decrypt(token, "artist:1"),
    ).toThrow();
    const [v, iv, tag, data] = token.split(".");
    const flipped = (data[0] === "A" ? "B" : "A") + data.slice(1);
    expect(() =>
      cipher.decrypt([v, iv, tag, flipped].join("."), "artist:1"),
    ).toThrow();
    expect(() => cipher.decrypt("texto-puro", "artist:1")).toThrow(
      "formato desconhecido",
    );
  });

  it("lê a chave do ambiente; em produção ela é obrigatória", () => {
    const key = randomBytes(32).toString("base64");
    const a = fieldCipherFromEnv({ DATA_ENCRYPTION_KEY: key });
    const b = fieldCipherFromEnv({ DATA_ENCRYPTION_KEY: key });
    expect(b.decrypt(a.encrypt("x", "c"), "c")).toBe("x");
    expect(() => fieldCipherFromEnv({ DATA_ENCRYPTION_KEY: "curta" })).toThrow(
      "32 bytes",
    );
    expect(() => fieldCipherFromEnv({ NODE_ENV: "production" })).toThrow(
      "não definida em produção",
    );
    const dev = fieldCipherFromEnv({ NODE_ENV: "development" });
    expect(dev.decrypt(dev.encrypt("x", "c"), "c")).toBe("x");
    expect(() => makeFieldCipher(randomBytes(16))).toThrow("32 bytes");
  });
});
