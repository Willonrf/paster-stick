"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/modules/identity";
import { updateInstallmentSettings } from "@/modules/payment";
import type { ActionState } from "../_components/action-form";
import { parseReais } from "./money-input";

/** Regra de parcelamento do cartão (/adm/pagamentos, só ADMIN). */
export async function updateInstallmentsAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) redirect("/entrar?proximo=%2Fadm%2Fpagamentos");
  const maxInstallments = Number(form.get("maxInstallments"));
  const rawMin = String(form.get("minInstallment") ?? "").trim();
  const minInstallmentCents = rawMin ? parseReais(rawMin) : null;
  if (rawMin && minInstallmentCents === null) {
    return { error: "Parcela mínima inválida. Use valores como 20,00." };
  }
  try {
    await updateInstallmentSettings(user, {
      maxInstallments,
      minInstallmentCents,
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "PaymentError") return { error: error.message };
      if (error.name === "AccessDeniedError") {
        return { error: "Você não tem permissão para esta ação." };
      }
    }
    throw error;
  }
  // A regra aparece na vitrine, no checkout, na ajuda e no pedido
  revalidatePath("/", "layout");
  return { message: "Parcelamento salvo." };
}
