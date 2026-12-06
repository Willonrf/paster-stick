import { APIError } from "better-auth/api";
import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./auth-actions";

const apiError = (status: "BAD_REQUEST" | "TOO_MANY_REQUESTS", code?: string) =>
  new APIError(status, code ? { code, message: code } : undefined);

describe("authErrorMessage", () => {
  it.each([
    [
      apiError("TOO_MANY_REQUESTS"),
      "Muitas tentativas. Aguarde um minuto e tente de novo.",
    ],
    [
      apiError("BAD_REQUEST", "PASSWORD_TOO_LONG"),
      "A senha pode ter no máximo 128 caracteres.",
    ],
    [apiError("BAD_REQUEST", "INVALID_EMAIL"), "Informe um e-mail válido."],
    [apiError("BAD_REQUEST", "OUTRO"), "padrão"],
    [apiError("BAD_REQUEST"), "padrão"],
  ])("%s", (error, message) => {
    expect(authErrorMessage(error, "padrão")).toBe(message);
  });

  it("deixa passar erros que não são do Better Auth", () => {
    const bug = new TypeError("bug");
    expect(() => authErrorMessage(bug, "padrão")).toThrow(bug);
  });
});
