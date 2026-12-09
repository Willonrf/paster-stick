"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { setArtistCommission } from "@/modules/creator";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import { registerArtistPayout } from "@/modules/payout";
import { redirectIfReauthRequired } from "./reauth";
import type { ActionState } from "../_components/action-form";
import { parsePercent, parseReais } from "./money-input";

/** Aviso mostrado no artista depois de cada ação (`?feito=`). */
export type ArtistDone = "repasse" | "comissao";

const artistId = z.uuid();

function formError(message: string) {
  const error = new Error(message);
  error.name = "CreatorError";
  return error;
}

/**
 * Sessão validada na própria action; os casos de uso exigem ADMIN com 2FA.
 * Deu certo: volta para o artista com o aviso.
 */
async function run(
  form: FormData,
  action: (user: CurrentUser, id: string) => Promise<ArtistDone>,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const id = artistId.safeParse(form.get("artistId"));
  if (!id.success) return { error: "Artista inválido. Recarregue a página." };
  let done: ArtistDone;
  try {
    done = await action(user, id.data);
  } catch (error) {
    redirectIfReauthRequired(error, `/adm/artistas/${id.data}`);
    if (error instanceof Error) {
      if (error.name === "PayoutError" || error.name === "CreatorError") {
        return { error: error.message };
      }
      if (error.name === "AccessDeniedError") {
        return { error: "Só a administração cuida dos artistas." };
      }
    }
    throw error;
  }
  revalidatePath("/adm/artistas", "layout");
  redirect(`/adm/artistas/${id.data}?feito=${done}`);
}

const text = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();

/** Registra o Pix já feito ao artista (sai do saldo disponível). */
export async function registerPayoutAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user, id) => {
    const amountCents = parseReais(text(form, "valor"));
    if (amountCents === null) throw formError("Informe o valor do Pix.");
    await registerArtistPayout(user, id, {
      amountCents,
      paidOn: text(form, "data"),
      reference: text(form, "referencia"),
    });
    return "repasse";
  });
}

/** Comissão das próximas vendas do artista (N2). */
export async function setCommissionAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user, id) => {
    const bps = parsePercent(text(form, "comissao"));
    if (bps === null) throw formError("Informe a comissão (ex.: 20 ou 17,5).");
    await setArtistCommission(user, id, bps);
    return "comissao";
  });
}
