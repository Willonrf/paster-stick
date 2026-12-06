/** Entrada inválida (ex.: CEP); a mensagem (pt-BR) pode ir para a interface. */
export class ShippingError extends Error {
  name = "ShippingError";
}

/** A cotação não pôde ser feita agora (transportadora fora do ar, sem origem). */
export class ShippingUnavailableError extends Error {
  name = "ShippingUnavailableError";
}
