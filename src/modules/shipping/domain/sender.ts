import { digits, isValidCnpj, normalizeCnpj } from "@/shared/documents";
import { ShippingError } from "./errors";

/**
 * Remetente da etiqueta (a loja): exigido pelo Melhor Envio para comprar o
 * frete. O CEP é o de origem das configurações de frete.
 */
export interface Sender {
  name: string;
  /** CNPJ sem pontuação (numérico ou alfanumérico). */
  companyDocument: string;
  /** Inscrição estadual; null = isento. */
  stateRegister: string | null;
  phone: string;
  email: string;
  street: string;
  number: string;
  complement: string | null;
  district: string;
  city: string;
  /** UF, duas letras. */
  state: string;
}

const required = (value: string, label: string, max: number) => {
  const v = value.trim();
  if (!v) throw new ShippingError(`Informe ${label} do remetente.`);
  if (v.length > max)
    throw new ShippingError(`${label} do remetente muito longo.`);
  return v;
};

/** Confere e normaliza o remetente antes de gravar. */
export function parseSender(input: Sender): Sender {
  const companyDocument = normalizeCnpj(input.companyDocument);
  if (!isValidCnpj(companyDocument)) {
    throw new ShippingError("CNPJ do remetente inválido.");
  }
  const phone = digits(input.phone);
  if (phone.length < 10 || phone.length > 11) {
    throw new ShippingError(
      "Telefone do remetente com DDD (10 ou 11 dígitos).",
    );
  }
  const email = input.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ShippingError("E-mail do remetente inválido.");
  }
  const state = input.state.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(state)) {
    throw new ShippingError("UF do remetente inválida.");
  }
  return {
    name: required(input.name, "o nome", 100),
    companyDocument,
    stateRegister: input.stateRegister?.trim() || null,
    phone,
    email,
    street: required(input.street, "a rua", 120),
    number: required(input.number, "o número", 20),
    complement: input.complement?.trim() || null,
    district: required(input.district, "o bairro", 80),
    city: required(input.city, "a cidade", 80),
    state,
  };
}
