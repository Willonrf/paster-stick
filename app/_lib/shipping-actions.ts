"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import {
  buyShippingLabel,
  markOrderShipped,
  updateSender,
} from "@/modules/shipping";
import type { ActionState } from "../_components/action-form";
import { loggerFor, withRequestLog } from "@/shared/log";

const log = loggerFor("shipping");

/**
 * Valida a sessão (o proxy pode não cobrir a rota da action); o caso de uso
 * confere o papel. Regra violada vira mensagem; falha do Melhor Envio também,
 * porque a compra pode ser retomada.
 */
async function shippingAction(
  run: (user: CurrentUser) => Promise<string>,
  path: string,
): Promise<ActionState> {
  const requestHeaders = await headers();
  const user = await getCurrentUser(requestHeaders);
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  return withRequestLog(requestHeaders, () => ship(user, run, path));
}

async function ship(
  user: CurrentUser,
  run: (user: CurrentUser) => Promise<string>,
  path: string,
): Promise<ActionState> {
  try {
    const message = await run(user);
    revalidatePath(path, "layout");
    return { message };
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "ShippingError") return { error: error.message };
      if (error.name === "AccessDeniedError") {
        return { error: "Você não tem permissão para esta ação." };
      }
    }
    log.error({ error }, "Falha na expedição");
    revalidatePath(path, "layout");
    return {
      error:
        "O Melhor Envio não respondeu como esperado. Tente de novo: a compra continua de onde parou, sem pagar duas vezes.",
    };
  }
}

const orderId = z.object({ orderId: z.uuid() });

/** Compra a etiqueta (carrinho → pagamento → geração) no Melhor Envio. */
export async function buyLabelAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = orderId
    .extend({
      recipientDocument: z.string().trim().max(20),
      recipientPhone: z.string().trim().max(20).default(""),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Pedido inválido." };
  return shippingAction(async (user) => {
    await buyShippingLabel(user, input.data);
    return "Etiqueta comprada. Imprima, cole no envelope e poste.";
  }, "/adm/pedidos");
}

/** PRONTO_PARA_ENVIO → ENVIADO com o código de rastreio. */
export async function markShippedAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = orderId
    .extend({ trackingCode: z.string().trim().max(40).default("") })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Pedido inválido." };
  return shippingAction(async (user) => {
    const code = await markOrderShipped(user, input.data);
    return `Pedido enviado com o rastreio ${code}. O cliente recebe o código por e-mail.`;
  }, "/adm/pedidos");
}

const field = (max: number) => z.string().trim().max(max);

/** Remetente das etiquetas (loja), em /adm/frete. */
export async function updateSenderAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = z
    .object({
      name: field(100),
      companyDocument: field(20),
      stateRegister: field(20),
      phone: field(20),
      email: field(120),
      street: field(120),
      number: field(20),
      complement: field(60),
      district: field(80),
      city: field(80),
      state: field(2),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Confira os campos do remetente." };
  return shippingAction(async (user) => {
    await updateSender(user, {
      ...input.data,
      stateRegister: input.data.stateRegister || null,
      complement: input.data.complement || null,
    });
    return "Remetente salvo.";
  }, "/adm/frete");
}
