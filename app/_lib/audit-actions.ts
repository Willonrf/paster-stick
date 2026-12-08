"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { discardDeadLetter, retryDeadLetter } from "@/modules/audit";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import type { ActionState } from "../_components/action-form";

const eventId = z.uuid();

/** Valida sessão e evento; regra do caso de uso vira mensagem. */
async function deadLetterAction(
  form: FormData,
  run: (user: CurrentUser, id: string) => Promise<string>,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const id = eventId.safeParse(form.get("eventId"));
  if (!id.success) return { error: "Evento inválido." };
  try {
    const message = await run(user, id.data);
    revalidatePath("/adm/fila");
    return { message };
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "AuditError") return { error: error.message };
      if (error.name === "AccessDeniedError") {
        return { error: "Você não tem permissão para esta ação." };
      }
    }
    throw error;
  }
}

export async function retryDeadLetterAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return deadLetterAction(form, async (user, id) => {
    const event = await retryDeadLetter(user, id);
    return `${event.type} voltou para a fila. O worker tenta de novo em instantes.`;
  });
}

const reason = z
  .string()
  .trim()
  .min(3, "Explique o que foi feito (3 a 300 caracteres).")
  .max(300, "Explique o que foi feito (3 a 300 caracteres).");

export async function discardDeadLetterAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const why = reason.safeParse(form.get("reason"));
  if (!why.success) return { error: why.error.issues[0].message };
  return deadLetterAction(form, async (user, id) => {
    const event = await discardDeadLetter(user, id, why.data);
    return `${event.type} encerrado sem reprocessar.`;
  });
}
