import { cookies, headers } from "next/headers";
import type { CartOwner } from "@/modules/cart";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";

export const CART_COOKIE = "ps_cart";
export const POSTAL_CODE_COOKIE = "ps_cep";

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: 60 * 60 * 24 * 60, // 60 dias
};

/**
 * Dono do carrinho: id do cookie (anônimo) e cliente logado, se houver.
 * Passe o usuário quando já o tiver lido, para não consultar a sessão de novo.
 */
export async function cartOwner(
  known?: CurrentUser | null,
): Promise<CartOwner> {
  const [store, user] = await Promise.all([
    cookies(),
    known === undefined ? headers().then(getCurrentUser) : known,
  ]);
  return {
    cartId: store.get(CART_COOKIE)?.value ?? null,
    customerId: user?.id ?? null,
  };
}

/** Só em Server Actions: guarda o id do carrinho e o último CEP usado. */
export async function rememberCart(cartId: string) {
  (await cookies()).set(CART_COOKIE, cartId, cookieOptions);
}

export async function rememberPostalCode(postalCode: string) {
  (await cookies()).set(POSTAL_CODE_COOKIE, postalCode, cookieOptions);
}

export async function lastPostalCode() {
  return (await cookies()).get(POSTAL_CODE_COOKIE)?.value ?? null;
}
