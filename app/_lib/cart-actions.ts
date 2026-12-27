"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import {
  MAX_LINE_QUANTITY,
  addToCart,
  getCart,
  estimateShipping,
  selectCartShipping,
  setCartCoupon,
  setCartPostalCode,
  updateCartItem,
  type ShippingChoice,
} from "@/modules/cart";
import { countFunnelStep } from "@/modules/funnel";
import { normalizeCouponCode } from "@/modules/pricing";
import {
  getShippingSettings,
  isService,
  normalizePostalCode,
} from "@/modules/shipping";
import type { ActionState } from "../_components/action-form";
import { cartOwner, rememberCart, rememberPostalCode } from "./cart";
import { toMiniCart, type MiniCart } from "./mini-cart";
import { tooManyAttempts } from "./rate-limit";

/** Regra do carrinho (ex.: indisponível, limite) vira mensagem; o resto sobe. */
function failure(error: unknown): ActionState {
  if (error instanceof Error && error.name === "CartError") {
    return { error: error.message };
  }
  throw error;
}

const sku = z.string().trim().min(3).max(120);
const quantity = z.coerce
  .number({ error: "Quantidade inválida." })
  .int("Quantidade inválida.")
  .min(1, "A quantidade mínima é 1.")
  .max(MAX_LINE_QUANTITY, `O máximo é ${MAX_LINE_QUANTITY} unidades por item.`);
const postalCode = z
  .string()
  .transform((raw) => normalizePostalCode(raw))
  .refine((cep) => cep !== null, "Informe um CEP válido, com 8 dígitos.");

/** Toda mutação do carrinho: revalida a loja (contador no cabeçalho). */
async function changeCart(run: () => Promise<string>, message?: string) {
  try {
    await rememberCart(await run());
  } catch (error) {
    return failure(error);
  }
  revalidatePath("/", "layout");
  return message ? { message } : {};
}

export async function addToCartAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = z.object({ sku, quantity }).safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  const owner = await cartOwner();
  const result = await changeCart(
    () => addToCart(owner, input.data.sku, input.data.quantity),
    "Adicionado ao carrinho.",
  );
  if (!result.error) after(() => countFunnelStep("item_adicionado"));
  return result;
}

export async function updateCartItemAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const remove = form.get("remove") === "1";
  const input = z
    .object({ sku, quantity: remove ? z.any() : quantity })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  const owner = await cartOwner();
  return changeCart(() =>
    updateCartItem(owner, input.data.sku, remove ? 0 : input.data.quantity),
  );
}

export async function couponAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const remove = form.get("remove") === "1";
  const code = normalizeCouponCode(String(form.get("code") ?? ""));
  if (!remove && !/^[A-Z0-9-]{3,30}$/.test(code)) {
    return { error: "Digite um código de cupom válido." };
  }
  if (!remove) {
    const limited = await tooManyAttempts("cupom");
    if (limited) return { error: limited };
  }
  const owner = await cartOwner();
  return changeCart(() => setCartCoupon(owner, remove ? null : code));
}

export async function postalCodeAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const input = postalCode.safeParse(form.get("postalCode") ?? "");
  if (!input.success) return { error: input.error.issues[0].message };
  const limited = await tooManyAttempts("frete");
  if (limited) return { error: limited };
  const owner = await cartOwner();
  await rememberPostalCode(input.data!);
  return changeCart(() => setCartPostalCode(owner, input.data));
}

export async function selectShippingAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const service = String(form.get("service") ?? "");
  if (!isService(service)) return { error: "Escolha uma opção de frete." };
  const owner = await cartOwner();
  return changeCart(() => selectCartShipping(owner, service));
}

export interface EstimateState extends ActionState {
  postalCode?: string;
  options?: ShippingChoice[];
}

/** Frete na página do produto: variante e quantidade escolhidas, até o CEP. */
export async function estimateShippingAction(
  _: EstimateState,
  form: FormData,
): Promise<EstimateState> {
  const input = z
    .object({ sku, quantity, postalCode })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  const limited = await tooManyAttempts("frete");
  if (limited) return { error: limited };
  try {
    const result = await estimateShipping({
      ...input.data,
      postalCode: input.data.postalCode!,
    });
    if (!result.ok) return { error: result.message };
    await rememberPostalCode(result.postalCode);
    return { postalCode: result.postalCode, options: result.options };
  } catch (error) {
    return failure(error);
  }
}

/** Resumo do carrinho para o painel lateral (preço sempre do servidor). */
export async function miniCartAction(): Promise<MiniCart> {
  const [cart, settings] = await Promise.all([
    cartOwner().then((owner) => getCart(owner)),
    getShippingSettings(),
  ]);
  return toMiniCart(cart, settings.freeShippingMinCents);
}

/** Muda a quantidade (0 remove) pelo painel e devolve o resumo atualizado. */
export async function updateMiniCartAction(
  rawSku: string,
  rawQuantity: number,
): Promise<{ cart: MiniCart; error?: string }> {
  const input = z
    .object({ sku, quantity: z.number().int().min(0).max(MAX_LINE_QUANTITY) })
    .safeParse({ sku: rawSku, quantity: rawQuantity });
  if (input.success) {
    const owner = await cartOwner();
    const result = await changeCart(() =>
      updateCartItem(owner, input.data.sku, input.data.quantity),
    );
    if ("error" in result && result.error) {
      return { cart: await miniCartAction(), error: result.error };
    }
  }
  return {
    cart: await miniCartAction(),
    error: input.success ? undefined : "Quantidade inválida.",
  };
}
