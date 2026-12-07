import type { EntityManager } from "typeorm";
import type { Cents } from "@/shared/money";
import {
  CartError,
  addLine,
  mergeLines,
  setLineQuantity,
  totalQuantity,
} from "../domain/cart";
import type {
  CartRepository,
  CartVariant,
  CatalogPort,
  PricingPort,
  PricingQuote,
  ShippingChoice,
  ShippingPort,
  StoredCart,
} from "./ports";

/** Quem está comprando: o carrinho do cookie e, se logado, o cliente. */
export interface CartOwner {
  cartId: string | null;
  customerId: string | null;
}

export interface CartItemView extends CartVariant {
  quantity: number;
  lineTotalCents: Cents;
}

export interface CartView {
  id: string | null;
  items: CartItemView[];
  /** Itens que saíram da loja: ficam visíveis, mas fora do preço. */
  unavailable: CartItemView[];
  quantity: number;
  pricing: PricingQuote;
  shipping:
    | {
        postalCode: string;
        options: ShippingChoice[];
        selected: ShippingChoice;
        missingForFreeCents: Cents | null;
      }
    | { postalCode: string; error: string }
    | null;
}

type Write = <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;

export function makeCart(deps: {
  repository: CartRepository;
  catalog: CatalogPort;
  pricing: PricingPort;
  shipping: ShippingPort;
  write: Write;
}) {
  const { repository, catalog, pricing, shipping, write } = deps;

  /**
   * Carrinho do dono, mesclando o anônimo ao da conta no primeiro acesso logado.
   * Sem login, o cookie só abre carrinho anônimo (nunca o de uma conta).
   */
  async function resolve(
    manager: EntityManager,
    owner: CartOwner,
  ): Promise<StoredCart | null> {
    const fromCookie = owner.cartId
      ? await repository.find(manager, owner.cartId)
      : null;
    const anonymous = fromCookie && !fromCookie.customerId ? fromCookie : null;
    if (!owner.customerId) return anonymous;

    const account = await repository.findByCustomer(manager, owner.customerId);
    if (!anonymous) return account;
    if (!account) {
      const adopted = { ...anonymous, customerId: owner.customerId };
      await repository.save(manager, adopted);
      return adopted;
    }
    const merged: StoredCart = {
      ...account,
      lines: mergeLines(account.lines, anonymous.lines),
      couponCode: account.couponCode ?? anonymous.couponCode,
      postalCode: account.postalCode ?? anonymous.postalCode,
      shippingService: account.postalCode
        ? account.shippingService
        : anonymous.shippingService,
    };
    await repository.delete(manager, anonymous.id);
    await repository.save(manager, merged);
    return merged;
  }

  /** Altera o carrinho (criando se preciso) e devolve o id para o cookie. */
  const mutate = (
    owner: CartOwner,
    change: (cart: StoredCart) => StoredCart | Promise<StoredCart>,
  ) =>
    write(async (manager) => {
      const cart =
        (await resolve(manager, owner)) ??
        (await repository.create(manager, owner.customerId));
      await repository.save(manager, await change(cart));
      return cart.id;
    });

  async function assertAvailable(sku: string) {
    const [variant] = await catalog.variantsBySku([sku]);
    if (!variant?.available) {
      throw new CartError("Este adesivo não está disponível no momento.");
    }
  }

  async function shippingFor(
    cart: StoredCart,
    quantity: number,
    itemsTotalCents: Cents,
  ): Promise<CartView["shipping"]> {
    if (!cart.postalCode || quantity === 0) return null;
    const result = await shipping.quote({
      postalCode: cart.postalCode,
      quantity,
      itemsTotalCents,
    });
    if (!result.ok)
      return { postalCode: cart.postalCode, error: result.message };
    return {
      postalCode: result.postalCode,
      options: result.options,
      selected:
        result.options.find((o) => o.service === cart.shippingService) ??
        result.options[0],
      missingForFreeCents: result.missingForFreeCents,
    };
  }

  return {
    async view(owner: CartOwner): Promise<CartView> {
      const cart = await write((manager) => resolve(manager, owner));
      const lines = cart?.lines ?? [];
      const variants = new Map(
        (await catalog.variantsBySku(lines.map((l) => l.sku))).map((v) => [
          v.sku,
          v,
        ]),
      );
      const all = lines.flatMap((line) => {
        const variant = variants.get(line.sku);
        return variant
          ? [
              {
                ...variant,
                quantity: line.quantity,
                lineTotalCents: variant.priceCents * line.quantity,
              },
            ]
          : [];
      });
      const items = all.filter((i) => i.available);
      const priced = {
        lines: items.map((i) => ({
          unitPriceCents: i.priceCents,
          quantity: i.quantity,
        })),
        couponCode: cart?.couponCode ?? null,
        customerId: owner.customerId,
      };
      let quote = await pricing.quote(priced);
      const quantity = totalQuantity(items);
      const shippingView = cart
        ? await shippingFor(cart, quantity, quote.price.itemsTotalCents)
        : null;
      if (shippingView && "selected" in shippingView) {
        quote = await pricing.quote({
          ...priced,
          shippingCents: shippingView.selected.priceCents,
        });
      }
      return {
        id: cart?.id ?? null,
        items,
        unavailable: all.filter((i) => !i.available),
        quantity,
        pricing: quote,
        shipping: shippingView,
      };
    },

    /** Quantidade de adesivos (cabeçalho da loja). */
    count: (owner: CartOwner) =>
      write(async (manager) =>
        totalQuantity((await resolve(manager, owner))?.lines ?? []),
      ),

    async add(owner: CartOwner, sku: string, quantity: number) {
      await assertAvailable(sku);
      return mutate(owner, (cart) => ({
        ...cart,
        lines: addLine(cart.lines, sku, quantity),
      }));
    },

    updateQuantity: (owner: CartOwner, sku: string, quantity: number) =>
      mutate(owner, async (cart) => {
        if (quantity > 0 && !cart.lines.some((l) => l.sku === sku)) {
          await assertAvailable(sku);
        }
        return { ...cart, lines: setLineQuantity(cart.lines, sku, quantity) };
      }),

    setCoupon: (owner: CartOwner, code: string | null) =>
      mutate(owner, (cart) => ({ ...cart, couponCode: code })),

    /** Guarda o CEP (já normalizado) e volta para o frete mais barato. */
    setPostalCode: (owner: CartOwner, postalCode: string | null) =>
      mutate(owner, (cart) => ({
        ...cart,
        postalCode,
        shippingService: null,
      })),

    selectShipping: (owner: CartOwner, service: string) =>
      mutate(owner, (cart) => {
        if (!cart.postalCode) throw new CartError("Informe o CEP primeiro.");
        return { ...cart, shippingService: service };
      }),

    /** Esvazia o carrinho e tira o cupom (pedido criado); CEP e frete ficam. */
    clear: (owner: CartOwner) =>
      write(async (manager) => {
        const cart = await resolve(manager, owner);
        if (cart) {
          await repository.save(manager, {
            ...cart,
            lines: [],
            couponCode: null,
          });
        }
      }),

    /** Frete estimado na página do produto (sem carrinho). */
    async estimate(input: {
      sku: string;
      quantity: number;
      postalCode: string;
    }) {
      const [variant] = await catalog.variantsBySku([input.sku]);
      if (!variant?.available) {
        throw new CartError("Este adesivo não está disponível no momento.");
      }
      return shipping.quote({
        postalCode: input.postalCode,
        quantity: input.quantity,
        itemsTotalCents: variant.priceCents * input.quantity,
      });
    },
  };
}
