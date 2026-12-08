import { describe, expect, it } from "vitest";
import { parseSender, type Sender } from "./sender";

const sender: Sender = {
  name: " Paster Stick ",
  companyDocument: "11.222.333/0001-81",
  stateRegister: " ",
  phone: "(11) 91234-5678",
  email: "Loja@Exemplo.com ",
  street: "Rua A",
  number: "10",
  complement: "",
  district: "Centro",
  city: "São Paulo",
  state: "sp",
};

describe("parseSender", () => {
  it("normaliza documento, telefone, e-mail e UF", () => {
    expect(parseSender(sender)).toEqual({
      ...sender,
      name: "Paster Stick",
      companyDocument: "11222333000181",
      stateRegister: null,
      phone: "11912345678",
      email: "loja@exemplo.com",
      complement: null,
      state: "SP",
    });
  });

  it.each([
    [{ companyDocument: "11222333000182" }, "CNPJ"],
    [{ phone: "1234" }, "Telefone"],
    [{ email: "loja" }, "E-mail"],
    [{ state: "São Paulo" }, "UF"],
    [{ street: " " }, "rua"],
    [{ city: "x".repeat(81) }, "muito longo"],
  ])("recusa %j", (patch, message) => {
    expect(() => parseSender({ ...sender, ...patch })).toThrow(message);
  });
});
