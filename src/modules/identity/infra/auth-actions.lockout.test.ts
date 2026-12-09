import { APIError } from "better-auth/api";
import { describe, expect, it } from "vitest";
import { authErrorMessage } from "./auth-actions";

describe("authErrorMessage", () => {
  it("conta bloqueada mostra a mensagem com o tempo restante", () => {
    const error = new APIError("TOO_MANY_REQUESTS", {
      code: "ACCOUNT_LOCKED",
      message: "Muitas tentativas erradas nesta conta. Tente de novo em 3 min.",
    });
    expect(authErrorMessage(error, "x")).toContain("3 min");
  });
});
