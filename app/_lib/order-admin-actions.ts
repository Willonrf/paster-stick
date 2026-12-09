"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import {
  cancelOrderByStaff,
  markOrderDelivered,
  registerInvoice,
} from "@/modules/ordering";
import type { ActionState } from "../_components/action-form";
import { redirectIfReauthRequired } from "./reauth";

/** Campos comuns a toda transição: o pedido e a versão que a equipe viu. */
const transitionFields = z.object({
  orderId: z.uuid(),
  version: z.coerce.number().int().min(1),
});

/**
 * Toda Server Action valida a sessão (o proxy pode não cobrir a rota em que ela
 * roda) e o caso de uso confere o papel. Regra violada vira mensagem.
 */
async function transitionAction(
  form: FormData,
  run: (
    user: CurrentUser,
    fields: z.infer<typeof transitionFields>,
  ) => Promise<string>,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const fields = transitionFields.safeParse(Object.fromEntries(form));
  if (!fields.success) return { error: "Pedido inválido." };
  try {
    const message = await run(user, fields.data);
    revalidatePath("/adm/pedidos", "layout");
    return { message };
  } catch (error) {
    redirectIfReauthRequired(error, `/adm/pedidos/${fields.data.orderId}`);
    if (error instanceof Error) {
      if (error.name === "OrderError") return { error: error.message };
      if (error.name === "OrderConflictError") {
        return {
          error:
            "O pedido foi alterado por outra pessoa. Recarregue a página e confira antes de continuar.",
        };
      }
      if (error.name === "AccessDeniedError") {
        return { error: "Você não tem permissão para esta ação." };
      }
    }
    throw error;
  }
}

const invoiceFields = z.object({
  invoiceNumber: z.string().trim().min(1, "Informe o número da nota.").max(20),
  invoiceKey: z.string().trim().min(1, "Informe a chave de acesso.").max(60),
});

/** PAGO → FATURADO: registra a NF-e emitida fora do sistema (N1, T8). */
export async function registerInvoiceAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const invoice = invoiceFields.safeParse(Object.fromEntries(form));
  if (!invoice.success) return { error: invoice.error.issues[0].message };
  return transitionAction(form, async (user, { orderId, version }) => {
    const order = await registerInvoice(user, {
      orderId,
      version,
      number: invoice.data.invoiceNumber,
      key: invoice.data.invoiceKey,
    });
    return `Nota fiscal registrada. Pedido #${order.number} faturado e enviado para a fila de impressão.`;
  });
}

/** ENVIADO → ENTREGUE, confirmado pela equipe. */
export async function markDeliveredAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return transitionAction(form, async (user, fields) => {
    const order = await markOrderDelivered(user, fields);
    return `Pedido #${order.number} entregue. O cliente recebe um e-mail.`;
  });
}

const cancelFields = z.object({
  reason: z
    .string()
    .trim()
    .min(3, "Informe o motivo do cancelamento.")
    .max(300, "Motivo muito longo (até 300 caracteres)."),
});

/** Cancela até a impressão começar; o reembolso sai pela saga (worker). */
export async function cancelOrderAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const cancel = cancelFields.safeParse(Object.fromEntries(form));
  if (!cancel.success) return { error: cancel.error.issues[0].message };
  return transitionAction(form, async (user, fields) => {
    const order = await cancelOrderByStaff(user, {
      ...fields,
      reason: cancel.data.reason,
    });
    return order.paymentId
      ? `Pedido #${order.number} cancelado. O reembolso é pedido ao Mercado Pago em instantes.`
      : `Pedido #${order.number} cancelado.`;
  });
}
