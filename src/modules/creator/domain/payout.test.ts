import { describe, expect, it } from "vitest";
import { maskDocument, maskPixKey, parseDocument, parsePixKey } from "./payout";

describe("documento do repasse", () => {
  it("reconhece CPF e CNPJ (inclusive alfanumérico) e guarda sem pontuação", () => {
    expect(parseDocument("529.982.247-25")).toEqual({
      kind: "CPF",
      value: "52998224725",
    });
    expect(parseDocument("11.222.333/0001-81")).toEqual({
      kind: "CNPJ",
      value: "11222333000181",
    });
    expect(parseDocument("12.abc.345/01de-35")).toEqual({
      kind: "CNPJ",
      value: "12ABC34501DE35",
    });
  });

  it("recusa dígito verificador errado e tamanho estranho", () => {
    expect(() => parseDocument("529.982.247-24")).toThrow("CPF inválido");
    expect(() => parseDocument("11.222.333/0001-82")).toThrow("CNPJ inválido");
    expect(() => parseDocument("1234")).toThrow("CPF (11 dígitos)");
    // 11 posições com letra não é CPF
    expect(() => parseDocument("52998224A25")).toThrow("CPF (11 dígitos)");
  });

  it("mostra só o final", () => {
    expect(maskDocument({ kind: "CPF", value: "52998224725" })).toBe(
      "•••.•••.247-25",
    );
    expect(maskDocument({ kind: "CNPJ", value: "12ABC34501DE35" })).toBe(
      "••.•••.•••/01DE-35",
    );
  });
});

describe("chave Pix", () => {
  it("normaliza cada tipo como o Banco Central registra", () => {
    expect(parsePixKey("CPF", "529.982.247-25").value).toBe("52998224725");
    expect(parsePixKey("CNPJ", "11.222.333/0001-81").value).toBe(
      "11222333000181",
    );
    expect(parsePixKey("EMAIL", " Ana@Exemplo.com ").value).toBe(
      "ana@exemplo.com",
    );
    expect(parsePixKey("TELEFONE", "(11) 91234-5678").value).toBe(
      "+5511912345678",
    );
    expect(parsePixKey("TELEFONE", "+55 11 91234-5678").value).toBe(
      "+5511912345678",
    );
    expect(
      parsePixKey("ALEATORIA", "123E4567-E89B-12D3-A456-426614174000").value,
    ).toBe("123e4567-e89b-12d3-a456-426614174000");
  });

  it("recusa valor que não é do tipo escolhido", () => {
    expect(() => parsePixKey("CPF", "11.222.333/0001-81")).toThrow(
      "CPF inválido",
    );
    expect(() => parsePixKey("CNPJ", "529.982.247-25")).toThrow(
      "CNPJ inválido",
    );
    expect(() => parsePixKey("EMAIL", "ana@")).toThrow("e-mail inválido");
    expect(() => parsePixKey("TELEFONE", "11 3123-4567")).toThrow("celular");
    expect(() => parsePixKey("ALEATORIA", "abc")).toThrow("chave aleatória");
  });

  it("mascara sem esconder o que permite reconhecer a chave", () => {
    expect(maskPixKey({ type: "EMAIL", value: "ana@exemplo.com" })).toBe(
      "a•••@exemplo.com",
    );
    expect(maskPixKey({ type: "TELEFONE", value: "+5511912345678" })).toBe(
      "(11) •••••-5678",
    );
    expect(
      maskPixKey({
        type: "ALEATORIA",
        value: "123e4567-e89b-12d3-a456-426614174000",
      }),
    ).toBe("123e4567-••••-••••-••••-••••••••••••");
    expect(maskPixKey({ type: "CPF", value: "52998224725" })).toBe(
      "•••.•••.247-25",
    );
    expect(maskPixKey({ type: "CNPJ", value: "11222333000181" })).toBe(
      "••.•••.•••/0001-81",
    );
  });
});
