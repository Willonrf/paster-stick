import { z } from "zod";
import { UFS } from "@/modules/ordering";
import { normalizePostalCode } from "@/modules/shipping";

const text = (label: string, max = 120) =>
  z
    .string()
    .trim()
    .min(1, `Informe ${label}.`)
    .max(max, `${label[0].toUpperCase()}${label.slice(1)} muito longo.`);

/** Campos do endereço de entrega (checkout e /conta/enderecos). */
export const addressFields = {
  recipient: text("o nome de quem recebe", 100),
  postalCode: z
    .string()
    .transform((raw) => normalizePostalCode(raw))
    .refine((cep) => cep !== null, "Informe um CEP válido, com 8 dígitos.")
    .transform((cep) => cep!),
  street: text("a rua"),
  number: text("o número", 20),
  complement: z
    .string()
    .trim()
    .max(60, "Complemento muito longo.")
    .optional()
    .transform((v) => v || null),
  district: text("o bairro", 80),
  city: text("a cidade", 80),
  state: z.enum(UFS, { error: "Escolha o estado (UF)." }),
};
