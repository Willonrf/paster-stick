"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/modules/identity";
import { cancelOrderByCustomer } from "@/modules/ordering";
import type { ActionState } from "../_components/action-form";

const fields = z.object({
  orderId: z.uuid(),
  version: z.coerce.number().int().min(1),
});

/** O cliente cancela o próprio pedido até a impressão começar (N10). */
export async function cancelMyOrderAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const parsed = fields.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Pedido inválido." };
  try {
    const order = await cancelOrderByCustomer(user, parsed.data);
    revalidatePath(`/clientzone/conta/pedidos/${order.id}`);
    revalidatePath("/clientzone/conta/pedidos");
    return {
      message: order.paymentId
        ? "Pedido cancelado. O reembolso sai pelo mesmo meio de pagamento; avisamos por e-mail."
        : "Pedido cancelado.",
    };
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "OrderError") return { error: error.message };
      if (error.name === "OrderConflictError") {
        return {
          error:
            "O pedido mudou enquanto você olhava. Recarregue a página e confira.",
        };
      }
    }
    throw error;
  }
}
