"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MATERIALS, SIZES } from "@/modules/catalog";
import {
  REVIEW_CHECKLIST,
  approveArtwork,
  rejectArtwork,
  requestArtworkChanges,
  startArtworkReview,
} from "@/modules/curation";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import type { ActionState } from "../_components/action-form";
import { parseReais } from "./money-input";
import { variantField } from "./product-form";

const target = z.object({
  artworkId: z.uuid(),
  version: z.coerce.number().int().min(1),
});

function curationError(message: string) {
  const error = new Error(message);
  error.name = "CurationError";
  return error;
}

/** Aviso mostrado na arte depois de cada ação (`?feito=`). */
export type ReviewDone = "revisao" | "aprovada" | "ajustes" | "rejeitada";

/**
 * Sessão validada na própria action; o caso de uso exige ADMIN com 2FA.
 * Deu certo: volta para a arte com o aviso (o formulário some com a mudança
 * de status, e a mensagem dele junto).
 */
async function run(
  form: FormData,
  action: (user: CurrentUser) => Promise<ReviewDone>,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  let done: ReviewDone;
  try {
    done = await action(user);
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "CurationError") return { error: error.message };
      if (error.name === "AccessDeniedError") {
        return { error: "Só a administração revisa artes." };
      }
    }
    throw error;
  }
  revalidatePath("/adm/curadoria", "layout");
  redirect(`/adm/curadoria/${String(form.get("artworkId"))}?feito=${done}`);
}

function parseTarget(form: FormData) {
  const input = target.safeParse({
    artworkId: form.get("artworkId"),
    version: form.get("version"),
  });
  if (!input.success)
    throw curationError("Arte inválida. Recarregue a página.");
  return input.data;
}

const text = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();

export async function startReviewAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user) => {
    await startArtworkReview(user, parseTarget(form));
    return "revisao";
  });
}

export async function approveArtworkAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user) => {
    const variants = [];
    for (const size of SIZES) {
      for (const material of MATERIALS) {
        const raw = text(form, variantField("preco", size, material));
        if (!raw) continue;
        const priceCents = parseReais(raw);
        if (priceCents === null) {
          throw curationError(`Preço inválido: "${raw}". Use o formato 12,90.`);
        }
        variants.push({ size, material, priceCents });
      }
    }
    const checklist = REVIEW_CHECKLIST.map((i) => i.id).filter(
      (id) => form.get(`checklist_${id}`) === "on",
    );
    await approveArtwork(user, { ...parseTarget(form), checklist, variants });
    return "aprovada";
  });
}

export async function requestChangesAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user) => {
    await requestArtworkChanges(user, {
      ...parseTarget(form),
      comment: text(form, "comentario"),
    });
    return "ajustes";
  });
}

export async function rejectArtworkAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user) => {
    await rejectArtwork(user, {
      ...parseTarget(form),
      reason: text(form, "motivo"),
      comment: text(form, "comentario"),
    });
    return "rejeitada";
  });
}
