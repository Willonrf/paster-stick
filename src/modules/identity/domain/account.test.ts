import { describe, expect, it } from "vitest";
import { anonymizedEmail, closeAccountBlocker, confirmsEmail } from "./account";

describe("exclusão da conta", () => {
  it("só o cliente exclui pela tela", () => {
    expect(closeAccountBlocker(["CLIENTE"])).toBeNull();
    expect(closeAccountBlocker(["CLIENTE", "ARTISTA"])).toMatch(
      "Contas de artista",
    );
    expect(closeAccountBlocker(["CLIENTE", "OPERADOR_PRODUCAO"])).toMatch(
      "Contas da equipe",
    );
    expect(closeAccountBlocker(["ADMIN"])).toMatch("Contas da equipe");
  });

  it("confirma com o próprio e-mail, sem diferenciar maiúsculas", () => {
    expect(confirmsEmail(" Ana@Exemplo.com ", "ana@exemplo.com")).toBe(true);
    expect(confirmsEmail("outra@exemplo.com", "ana@exemplo.com")).toBe(false);
    expect(confirmsEmail("", "ana@exemplo.com")).toBe(false);
  });

  it("o e-mail anonimizado é único e não entregável", () => {
    expect(anonymizedEmail("abc")).toBe("excluida-abc@anonimo.invalid");
  });
});
