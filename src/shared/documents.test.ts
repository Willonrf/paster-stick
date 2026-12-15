import { describe, expect, it } from "vitest";
import {
  formatCnpj,
  formatCpf,
  formatPhone,
  isValidCnpj,
  isValidCpf,
  maskCpf,
  maskPhone,
  normalizePhone,
} from "./documents";

describe("documentos", () => {
  it("confere o CPF pelos dígitos verificadores", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("529.982.247-24")).toBe(false);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("5299822472")).toBe(false);
  });

  it("confere o CNPJ pelos dígitos verificadores", () => {
    expect(isValidCnpj("11.222.333/0001-81")).toBe(true);
    expect(isValidCnpj("46867029000176")).toBe(true);
    expect(isValidCnpj("11.222.333/0001-82")).toBe(false);
    expect(isValidCnpj("00000000000000")).toBe(false);
    expect(isValidCnpj("1122233300018")).toBe(false);
  });

  it("aceita o CNPJ alfanumérico (exemplo da Receita)", () => {
    expect(isValidCnpj("12.ABC.345/01DE-35")).toBe(true);
    expect(isValidCnpj("12abc34501de35")).toBe(true);
    expect(isValidCnpj("12.ABC.345/01DE-36")).toBe(false);
    // Os dois verificadores são sempre dígitos
    expect(isValidCnpj("12.ABC.345/01DE-3A")).toBe(false);
    expect(isValidCnpj("AAAAAAAAAAAAAA")).toBe(false);
  });
});

describe("formatCnpj", () => {
  it("pontua o numérico e o alfanumérico; outro tamanho fica como veio", () => {
    expect(formatCnpj("11222333000181")).toBe("11.222.333/0001-81");
    expect(formatCnpj("12abc34501de35")).toBe("12.ABC.345/01DE-35");
    expect(formatCnpj("123")).toBe("123");
  });
});

describe("contato do comprador", () => {
  it("telefone: fixo ou celular com DDD, com ou sem +55", () => {
    expect(normalizePhone("(11) 91234-5678")).toBe("11912345678");
    expect(normalizePhone("+55 21 3123-4567")).toBe("2131234567");
    expect(normalizePhone("5511912345678")).toBe("11912345678");
    expect(normalizePhone("11 81234-5678")).toBeNull(); // 11 dígitos sem o 9
    expect(normalizePhone("01 3123-4567")).toBeNull(); // DDD inválido
    expect(normalizePhone("11 9123-456")).toBeNull();
    expect(normalizePhone("11 7123-4567")).toBeNull(); // fixo começa em 2 a 5
    expect(formatPhone("11912345678")).toBe("(11) 91234-5678");
    expect(formatPhone("2131234567")).toBe("(21) 3123-4567");
    expect(maskPhone("11912345678")).toBe("(11) •••••-5678");
  });

  it("CPF mascarado", () => {
    expect(maskCpf("529.982.247-25")).toBe("•••.•••.247-25");
    expect(formatCpf("52998224725")).toBe("529.982.247-25");
  });
});
