import { describe, expect, it } from "vitest";
import { hasBearerToken } from "./bearer";

const TOKEN = "t".repeat(44);

describe("hasBearerToken", () => {
  it("aceita o token certo", () => {
    expect(hasBearerToken(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
  });

  it("recusa token errado, ausente ou em outro esquema", () => {
    expect(hasBearerToken(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
    expect(hasBearerToken(undefined, TOKEN)).toBe(false);
    expect(hasBearerToken("", TOKEN)).toBe(false);
    expect(hasBearerToken(`Basic ${TOKEN}`, TOKEN)).toBe(false);
    expect(hasBearerToken(TOKEN, TOKEN)).toBe(false);
  });

  it("sem token configurado, ou curto demais, ninguém passa", () => {
    expect(hasBearerToken("Bearer ", undefined)).toBe(false);
    expect(hasBearerToken("Bearer ", "")).toBe(false);
    expect(hasBearerToken("Bearer curto", "curto")).toBe(false);
  });
});
