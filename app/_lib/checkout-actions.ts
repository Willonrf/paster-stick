"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { setCartPostalCode } from "@/modules/cart";
import { getCurrentUser } from "@/modules/identity";
import { addSavedAddress, placeOrder } from "@/modules/ordering";
import { payWithPix } from "@/modules/payment";
import {
  lookupAddress,
  normalizePostalCode,
  type FoundAddress,
} from "@/modules/shipping";
import type { ActionState } from "../_components/action-form";
import { addressFields } from "./address-schema";
import { cartOwner, rememberCart, rememberPostalCode } from "./cart";
import { tooManyAttempts } from "./rate-limit";
import { parseDeviceId } from "./device-id";
import { isValidCpf, normalizePhone } from "@/shared/documents";
import { loggerFor, withRequestLog } from "@/shared/log";

const log = loggerFor("checkout");

export interface PostalCodeState extends ActionState {
  address?: FoundAddress | null;
  /** Endereço salvo escolhido (preenche o formulário de entrega). */
  savedAddressId?: string;
}

/**
 * CEP do checkout: recalcula o frete do carrinho e busca o endereço. Vindo de
 * um endereço salvo, devolve o id dele para o formulário se preencher.
 */
export async function checkoutPostalCodeAction(
  _: PostalCodeState,
  form: FormData,
): Promise<PostalCodeState> {
  const cep = normalizePostalCode(String(form.get("postalCode") ?? ""));
  if (!cep) return { error: "Informe um CEP válido, com 8 dígitos." };
  const limited = await tooManyAttempts("frete");
  if (limited) return { error: limited };
  const owner = await cartOwner();
  const [cartId, address] = await Promise.all([
    setCartPostalCode(owner, cep),
    lookupAddress(cep),
  ]);
  await Promise.all([rememberCart(cartId), rememberPostalCode(cep)]);
  revalidatePath("/checkout");
  const saved = z.uuid().safeParse(form.get("savedAddressId"));
  return { address, savedAddressId: saved.success ? saved.data : undefined };
}

const orderInput = z.object({
  document: z
    .string()
    .trim()
    .refine(isValidCpf, "Informe um CPF válido (11 números)."),
  phone: z
    .string()
    .trim()
    .refine(
      (v) => normalizePhone(v) !== null,
      "Informe o celular com DDD, como (11) 91234-5678.",
    ),
  ...addressFields,
  paymentMethod: z.enum(["PIX", "CARTAO"], {
    error: "Escolha a forma de pagamento.",
  }),
  expectedTotalCents: z.coerce.number().int().min(0),
  checkoutKey: z.uuid({ error: "Recarregue a página e confirme de novo." }),
});

/** Finaliza a compra: cria o pedido e, no Pix, já gera a cobrança. */
export async function placeOrderAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const requestHeaders = await headers();
  const user = await getCurrentUser(requestHeaders);
  if (!user) return { error: "Entre ou crie sua conta para finalizar." };
  // requestId em todas as linhas (pedido criado, cobrança criada…)
  return withRequestLog(requestHeaders, () => place(user, form));
}

async function place(
  user: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  form: FormData,
): Promise<ActionState> {
  const limited = await tooManyAttempts("pedido", user.id);
  if (limited) return { error: limited };
  const input = orderInput.safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  const {
    paymentMethod,
    expectedTotalCents,
    checkoutKey,
    document,
    phone,
    ...address
  } = input.data;
  const owner = await cartOwner(user);
  let orderId: string;
  try {
    const order = await placeOrder({
      customer: user,
      cartId: owner.cartId,
      address,
      buyer: { document, phone },
      paymentMethod,
      expectedTotalCents,
      checkoutKey,
    });
    orderId = order.id;
    if (form.get("saveAddress") === "on") {
      // Guardar o endereço é conveniência: se falhar (limite de 5), o
      // pedido já criado segue
      await addSavedAddress(user, {
        label: null,
        address,
        makeDefault: false,
      }).catch((error: unknown) => {
        log.warn({ error, orderId }, "Endereço do pedido não foi guardado");
      });
    }
  } catch (error) {
    if (error instanceof Error && error.name === "OrderError") {
      return { error: error.message };
    }
    throw error;
  }
  let pixFailed = false;
  if (paymentMethod === "PIX") {
    // Sem Pix agora (gateway fora do ar), a página do pedido avisa e oferece gerar de novo
    const deviceId = parseDeviceId(form.get("deviceId"));
    await payWithPix(user, orderId, deviceId).catch((error: unknown) => {
      pixFailed = true;
      log.error({ error, orderId }, "Falha ao gerar o Pix do pedido");
    });
  }
  revalidatePath("/", "layout");
  redirect(`/conta/pedidos/${orderId}${pixFailed ? "?pix=erro" : ""}`);
}
