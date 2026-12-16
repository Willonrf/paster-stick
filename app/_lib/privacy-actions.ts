"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { closeMyAccount, getCurrentUser } from "@/modules/identity";
import type { ActionState } from "../_components/action-form";
import { redirectIfReauthRequired } from "./reauth";
import { tooManyAttempts } from "./rate-limit";
import { collectPersonalData } from "./personal-data";

export interface ExportResult {
  error?: string;
  json?: string;
  filename?: string;
}

/**
 * Dados pessoais da conta logada em JSON (LGPD). O navegador baixa o
 * arquivo: nada fica gravado no servidor.
 */
export async function exportMyDataAction(): Promise<ExportResult> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const limited = await tooManyAttempts("exportacao", user.id);
  if (limited) return { error: limited };
  const now = new Date();
  const data = await collectPersonalData(user, now);
  return {
    json: JSON.stringify(data, null, 2),
    filename: `paster-stick-meus-dados-${now.toISOString().slice(0, 10)}.json`,
  };
}

/** Exclui (anonimiza) a conta logada; a sessão acaba junto. */
export async function closeAccountAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  try {
    await closeMyAccount(user, {
      confirmEmail: String(form.get("email") ?? ""),
    });
  } catch (error) {
    redirectIfReauthRequired(error, "/conta/privacidade");
    if (error instanceof Error && error.name === "AccountError") {
      return { error: error.message };
    }
    throw error;
  }
  redirect("/conta-excluida");
}
