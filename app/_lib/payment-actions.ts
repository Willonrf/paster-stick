"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/modules/identity";
import {
  INSTALLMENTS_LIMIT,
  payWithCard,
  payWithPix,
  rejectionMessage,
  simulatePixPaid,
} from "@/modules/payment";
import type { ActionState } from "../_components/action-form";
import { parseDeviceId } from "./device-id";
import { loggerFor, withRequestLog } from "@/shared/log";

const log = loggerFor("payment");

const orderId = z.uuid();

/** Regra do pagamento vira mensagem; o resto sobe (erro do servidor). */
async function attempt(
  id: unknown,
  run: (
    user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
    orderId: string,
  ) => Promise<ActionState | void>,
): Promise<ActionState> {
  const requestHeaders = await headers();
  const user = await getCurrentUser(requestHeaders);
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const parsed = orderId.safeParse(id);
  if (!parsed.success) return { error: "Pedido inválido." };
  return withRequestLog(requestHeaders, async (): Promise<ActionState> => {
    try {
      const result = await run(user, parsed.data);
      revalidatePath(`/conta/pedidos/${parsed.data}`);
      return result ?? {};
    } catch (error) {
      if (error instanceof Error && error.name === "PaymentError") {
        return { error: error.message };
      }
      log.error({ error }, "Falha no pagamento");
      return {
        error: "Não foi possível falar com o meio de pagamento. Tente de novo.",
      };
    }
  });
}

export async function generatePixAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return attempt(form.get("orderId"), async (user, id) => {
    await payWithPix(user, id, parseDeviceId(form.get("deviceId")));
  });
}

/** Ambiente de teste: marca o Pix pendente como pago (como o webhook faria). */
export async function simulatePixAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return attempt(form.get("orderId"), async (user, id) => {
    await simulatePixPaid(user, id);
    return { message: "Pix simulado como pago." };
  });
}

/** Dados que o Card Payment Brick entrega no onSubmit (token, nunca o cartão). */
const cardInput = z.object({
  token: z.string().min(8).max(200),
  payment_method_id: z.string().min(2).max(40),
  payment_type_id: z.enum(["credit_card", "debit_card"]).nullish(),
  issuer_id: z.union([z.string(), z.number()]).nullish(),
  installments: z.coerce.number().int().min(1).max(INSTALLMENTS_LIMIT),
  payer: z.object({
    email: z.email(),
    identification: z
      .object({ type: z.string().max(10), number: z.string().max(20) })
      .nullish(),
  }),
});

export async function payWithCardAction(
  id: string,
  data: unknown,
  additional?: unknown,
  deviceId?: unknown,
): Promise<ActionState> {
  // O tipo do cartão vem no 2º argumento do onSubmit do Brick (additionalData)
  const paymentTypeId = z
    .object({ paymentTypeId: z.enum(["credit_card", "debit_card"]) })
    .safeParse(additional);
  const card = cardInput.safeParse(data);
  if (!card.success) return { error: "Confira os dados do cartão." };
  return attempt(id, async (user, orderId) => {
    const { token, payment_method_id, issuer_id, installments, payer } =
      card.data;
    const payment = await payWithCard(
      user,
      orderId,
      {
        token,
        paymentMethodId: payment_method_id,
        paymentTypeId:
          card.data.payment_type_id ??
          (paymentTypeId.success ? paymentTypeId.data.paymentTypeId : null),
        issuerId: issuer_id ? String(issuer_id) : null,
        installments,
        payerEmail: payer.email,
        identification: payer.identification ?? null,
      },
      parseDeviceId(deviceId),
    );
    if (payment.status === "RECUSADO" || payment.status === "CANCELADO") {
      return { error: rejectionMessage(payment.statusDetail) };
    }
    return {
      message:
        payment.status === "APROVADO"
          ? "Pagamento aprovado!"
          : "Pagamento em análise. Avisaremos por e-mail.",
    };
  });
}
