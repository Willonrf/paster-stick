"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, getCurrentUser, requestEmailChange } from "@/modules/identity";
import type { ActionState } from "../_components/action-form";
import { tooManyAttempts } from "./rate-limit";
import { redirectIfReauthRequired } from "./reauth";

const PAGE = "/conta/dados";

async function requireUser() {
  const user = await getCurrentUser(await headers());
  if (!user) redirect(`/entrar?proximo=${encodeURIComponent(PAGE)}`);
  return user;
}

/** Nome da conta (L2). */
export async function updateNameAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  await requireUser();
  const name = z
    .string()
    .trim()
    .min(2, "Informe seu nome.")
    .max(100, "Nome muito longo.")
    .safeParse(form.get("name"));
  if (!name.success) return { error: name.error.issues[0].message };
  const result = await auth().updateName(await headers(), name.data);
  if (!result.ok) return { error: result.error };
  revalidatePath("/", "layout");
  return { message: "Nome salvo." };
}

/**
 * Troca do e-mail (L2): login recente, link para o endereço novo. A resposta
 * é a mesma exista ou não outra conta com ele.
 */
export async function changeEmailAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await requireUser();
  const email = z
    .email("Informe um e-mail válido.")
    .trim()
    .toLowerCase()
    .safeParse(form.get("email"));
  if (!email.success) return { error: email.error.issues[0].message };
  // Manda e-mail: limite por IP e por destinatário, como os outros links
  const limited =
    (await tooManyAttempts("email-ip")) ??
    (await tooManyAttempts("email-destino", email.data));
  if (limited) return { error: limited };
  let result;
  try {
    result = await requestEmailChange(user, await headers(), email.data);
  } catch (error) {
    redirectIfReauthRequired(error, PAGE);
    throw error;
  }
  if (!result.ok) return { error: result.error };
  return {
    message: `Se ${email.data} puder ser usado, enviamos para ele um link de confirmação (vale 24 horas). O e-mail da conta só muda depois que você confirmar.`,
  };
}
