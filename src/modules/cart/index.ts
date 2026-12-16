import { getDataSource } from "@/shared/db/data-source";
import type { EventHandler } from "@/shared/events";
import { makeCart, type CartOwner } from "./application/cart";
import { makeCartHandlers } from "./application/handlers";
import {
  catalogAdapter,
  pricingAdapter,
  shippingAdapter,
} from "./infra/adapters";
import { typeormCartRepository } from "./infra/cart.repository";
import { CartSchema } from "./infra/cart.schema";
import { purgeAbandonedCarts as purge } from "./infra/retention";

export { cartSchemas } from "./infra/cart.schema";
export { CartError, MAX_LINE_QUANTITY } from "./domain/cart";
export type { CartItemView, CartOwner, CartView } from "./application/cart";
export type { ShippingChoice, ShippingResult } from "./application/ports";

const cart = makeCart({
  repository: typeormCartRepository,
  catalog: catalogAdapter,
  pricing: pricingAdapter,
  shipping: shippingAdapter,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Carrinho com preços atuais, descontos, frete e total (tudo no servidor). */
export const getCart = (owner: CartOwner) => cart.view(owner);

/** Esvazia o carrinho depois do pedido criado. */
export const clearCart = (owner: CartOwner) => cart.clear(owner);

export const countCartItems = (owner: CartOwner) => cart.count(owner);

/** As mutações devolvem o id do carrinho, para o cookie. */
export const addToCart = (owner: CartOwner, sku: string, quantity: number) =>
  cart.add(owner, sku, quantity);

export const updateCartItem = (
  owner: CartOwner,
  sku: string,
  quantity: number,
) => cart.updateQuantity(owner, sku, quantity);

export const setCartCoupon = (owner: CartOwner, code: string | null) =>
  cart.setCoupon(owner, code);

export const setCartPostalCode = (
  owner: CartOwner,
  postalCode: string | null,
) => cart.setPostalCode(owner, postalCode);

export const selectCartShipping = (owner: CartOwner, service: string) =>
  cart.selectShipping(owner, service);

/** Frete para a página do produto, a partir do preço atual da variante. */
export const estimateShipping = (input: {
  sku: string;
  quantity: number;
  postalCode: string;
}) => cart.estimate(input);

/** Handler de `usuario.anonimizado`: apaga o carrinho da conta excluída. */
export const cartHandlers = (): EventHandler[] =>
  makeCartHandlers({
    // Itens saem junto (ON DELETE CASCADE)
    deleteCustomerCarts: async (manager, customerId) => {
      await manager.delete(CartSchema, { customerId });
    },
  }) as EventHandler[];

/** Job do worker: apaga carrinhos anônimos parados há mais de 60 dias. */
export const purgeAbandonedCarts = async () =>
  purge((await getDataSource()).manager);
