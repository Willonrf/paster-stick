"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getCurrentUser } from "@/modules/identity";
import {
  addSavedAddress,
  makeSavedAddressDefault,
  removeSavedAddress,
  updateSavedAddress,
} from "@/modules/ordering";
import {
  lookupAddress,
  normalizePostalCode,
  type FoundAddress,
} from "@/modules/shipping";
import type { ActionState } from "../_components/action-form";
import { addressFields } from "./address-schema";
import { tooManyAttempts } from "./rate-limit";

const PAGE = "/conta/enderecos";

async function requireUser() {
  const user = await getCurrentUser(await headers());
  if (!user) redirect(`/entrar?proximo=${encodeURIComponent(PAGE)}`);
  return user;
}

/** Mensagem da regra (limite de 5, não encontrado); outros erros sobem. */
function ruleMessage(error: unknown) {
  if (error instanceof Error && error.name === "OrderError") {
    return { error: error.message };
  }
  throw error;
}

const addressInput = z.object({
  id: z
    .union([z.uuid(), z.literal("")])
    .optional()
    .transform((v) => v || null),
  label: z
    .string()
    .trim()
    .max(30, "Apelido muito longo (até 30 caracteres).")
    .optional()
    .transform((v) => v || null),
  ...addressFields,
  makeDefault: z
    .literal("on")
    .optional()
    .transform((v) => v === "on"),
});

/** Guarda um endereço novo ou altera um da própria conta (L2). */
export async function saveAddressAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const input = addressInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  const { id, label, makeDefault, ...address } = input.data;
  try {
    if (id) {
      await updateSavedAddress(user, id, { label, address, makeDefault });
    } else {
      await addSavedAddress(user, { label, address, makeDefault });
    }
  } catch (error) {
    return ruleMessage(error);
  }
  revalidatePath(PAGE);
  redirect(`${PAGE}?salvo=1`);
}

const idOf = (form: FormData) => z.uuid().safeParse(form.get("id"));

export async function removeAddressAction(form: FormData) {
  const user = await requireUser();
  const id = idOf(form);
  if (id.success) {
    await removeSavedAddress(user, id.data).catch(ruleMessage);
  }
  revalidatePath(PAGE);
}

export async function makeDefaultAddressAction(form: FormData) {
  const user = await requireUser();
  const id = idOf(form);
  if (id.success) {
    await makeSavedAddressDefault(user, id.data).catch(ruleMessage);
  }
  revalidatePath(PAGE);
}

export interface AddressLookupState extends ActionState {
  /** CEP buscado (8 dígitos), mesmo sem endereço encontrado. */
  postalCode?: string;
  /** null: CEP sem cadastro (a pessoa preenche à mão). */
  address?: FoundAddress | null;
}

/** "Buscar CEP" do formulário de endereço (preenche rua, bairro e cidade). */
export async function lookupPostalCodeAction(
  _: AddressLookupState,
  form: FormData,
): Promise<AddressLookupState> {
  await requireUser();
  const cep = normalizePostalCode(String(form.get("postalCode") ?? ""));
  if (!cep) return { error: "Informe um CEP válido, com 8 dígitos." };
  const limited = await tooManyAttempts("frete");
  if (limited) return { error: limited };
  return { postalCode: cep, address: await lookupAddress(cep) };
}
