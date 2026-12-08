import { describe, expect, it } from "vitest";
import { parseTrackingCode, trackingUrl } from "./shipment";

describe("parseTrackingCode", () => {
  it("aceita Correios e Melhor Envio, em maiúsculas e sem espaços", () => {
    expect(parseTrackingCode(" ab 123456789 br ")).toBe("AB123456789BR");
    expect(parseTrackingCode("ME23002OWZ7BR")).toBe("ME23002OWZ7BR");
  });

  it.each(["", "123", "AB123BR", "AB-123456789-BR"])("recusa %j", (code) => {
    expect(() => parseTrackingCode(code)).toThrow(
      "Código de rastreio inválido",
    );
  });

  it("monta o link público de rastreio", () => {
    expect(trackingUrl("AB123456789BR")).toBe(
      "https://www.melhorrastreio.com.br/rastreio/AB123456789BR",
    );
  });
});
