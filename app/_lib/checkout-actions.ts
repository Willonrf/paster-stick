"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { setCartPostalCode } from "@/modules/cart";
import { getCurrentUser } from "@/modules/identity";
import { UFS, placeOrder } from "@/modules/ordering";
import { payWithPix } from "@/modules/payment";
import {
  lookupAddress,
  normalizePostalCode,
  type FoundAddress,
} from "@/modules/shipping";
import type { ActionState } from "../_components/action-form";
import { cartOwner, rememberCart, rememberPostalCode } from "./cart";
import { tooManyAttempts } from "./rate-limit";
import { parseDeviceId } from "./device-id";
import { isValidCpf, normalizePhone } from "@/shared/documents";
import { loggerFor } from "@/shared/log";

const log = loggerFor("checkout");

export interface PostalCodeState extends ActionState {
  address?: FoundAddress | null;
}

/** CEP do checkout: recalcula o frete do carrinho e busca o endereço. */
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
  return { address };
}

const text = (label: string, max = 120) =>
  z
    .string()
    .trim()
    .min(1, `Informe ${label}.`)
    .max(max, `${label[0].toUpperCase()}${label.slice(1)} muito longo.`);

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
  recipient: text("o nome de quem recebe", 100),
  postalCode: z
    .string()
    .transform((raw) => normalizePostalCode(raw))
    .refine((cep) => cep !== null, "Informe um CEP válido, com 8 dígitos."),
  street: text("a rua"),
  number: text("o número", 20),
  complement: z
    .string()
    .trim()
    .max(60, "Complemento muito longo.")
    .transform((v) => v || null),
  district: text("o bairro", 80),
  city: text("a cidade", 80),
  state: z.enum(UFS, { error: "Escolha o estado (UF)." }),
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
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Entre ou crie sua conta para finalizar." };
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
      address: { ...address, postalCode: address.postalCode! },
      buyer: { document, phone },
      paymentMethod,
      expectedTotalCents,
      checkoutKey,
    });
    orderId = order.id;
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
