"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  PIX_KEY_TYPES,
  completeArtistOnboarding,
  updateArtistProfile,
} from "@/modules/creator";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import type { ActionState } from "../_components/action-form";
import { redirectIfReauthRequired } from "./reauth";

/** Sessão + regra do caso de uso virando mensagem na tela. */
async function creatorAction(
  run: (user: CurrentUser) => Promise<ActionState | void>,
  returnTo = "/creatorzone",
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  try {
    return (await run(user)) ?? {};
  } catch (error) {
    redirectIfReauthRequired(error, returnTo);
    if (error instanceof Error) {
      if (error.name === "CreatorError") return { error: error.message };
      if (error.name === "AccessDeniedError") {
        return { error: "Esta área é para artistas parceiros." };
      }
    }
    throw error;
  }
}

const text = (max: number) => z.string().max(max).default("");

const onboardingForm = z.object({
  displayName: z.string().max(60).optional(),
  document: text(20),
  pixKeyType: z.enum(PIX_KEY_TYPES, { error: "Escolha o tipo da chave Pix." }),
  pixKey: text(100),
  acceptTerms: z.literal("on").optional(),
});

export async function onboardingAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = onboardingForm.safeParse(
    Object.fromEntries(
      ["displayName", "document", "pixKeyType", "pixKey", "acceptTerms"]
        .filter((k) => form.has(k))
        .map((k) => [k, form.get(k)]),
    ),
  );
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const input = parsed.data;
  let first = false;
  const result = await creatorAction(async (user) => {
    first = input.displayName !== undefined;
    await completeArtistOnboarding(user, {
      ...input,
      acceptTerms: input.acceptTerms === "on",
    });
    revalidatePath("/creatorzone", "layout");
    return { message: "Dados de repasse atualizados." };
  }, "/creatorzone/cadastro");
  // Primeiro cadastro: volta para o início da área, já liberada
  if (first && !result.error) redirect("/creatorzone");
  return result;
}

const profileForm = z.object({
  displayName: text(60),
  bio: text(1000),
  avatarUrl: text(300),
  instagram: text(60),
  tiktok: text(60),
  site: text(300),
});

export async function updateProfileAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const parsed = profileForm.safeParse(
    Object.fromEntries(
      Object.keys(profileForm.shape).map((k) => [k, form.get(k) ?? ""]),
    ),
  );
  if (!parsed.success) {
    return { error: "Algum campo passou do tamanho máximo." };
  }
  return creatorAction(async (user) => {
    await updateArtistProfile(user, parsed.data);
    revalidatePath("/creatorzone", "layout");
    return { message: "Perfil salvo." };
  });
}
