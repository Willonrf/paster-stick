import type { EntityManager } from "typeorm";
import type { CartRepository, StoredCart } from "../application/ports";
import { CartItemSchema, CartSchema, type CartRow } from "./cart.schema";

async function load(
  manager: EntityManager,
  row: CartRow | null,
): Promise<StoredCart | null> {
  if (!row) return null;
  const items = await manager.find(CartItemSchema, {
    where: { cartId: row.id },
    order: { position: "ASC" },
  });
  return {
    id: row.id,
    customerId: row.customerId,
    couponCode: row.couponCode,
    postalCode: row.postalCode,
    shippingService: row.shippingService,
    lines: items.map(({ sku, quantity }) => ({ sku, quantity })),
  };
}

/** Linha travada até o fim da transação: duas abas não perdem itens. */
const findLocked = (manager: EntityManager, where: Partial<CartRow>) =>
  manager
    .createQueryBuilder(CartSchema, "c")
    .where(where)
    .setLock("pessimistic_write")
    .getOne();

export const typeormCartRepository: CartRepository = {
  async find(manager, id) {
    // Cookie adulterado não é UUID: trata como carrinho inexistente
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    return load(manager, await findLocked(manager, { id }));
  },

  async findByCustomer(manager, customerId) {
    return load(manager, await findLocked(manager, { customerId }));
  },

  async create(manager, customerId) {
    const { identifiers } = await manager.insert(CartSchema, { customerId });
    return {
      id: identifiers[0].id as string,
      customerId,
      couponCode: null,
      postalCode: null,
      shippingService: null,
      lines: [],
    };
  },

  async save(manager, cart) {
    await manager.update(
      CartSchema,
      { id: cart.id },
      {
        customerId: cart.customerId,
        couponCode: cart.couponCode,
        postalCode: cart.postalCode,
        shippingService: cart.shippingService,
      },
    );
    await manager.delete(CartItemSchema, { cartId: cart.id });
    if (cart.lines.length) {
      await manager.insert(
        CartItemSchema,
        cart.lines.map((line, position) => ({
          cartId: cart.id,
          ...line,
          position,
        })),
      );
    }
  },

  async delete(manager, id) {
    await manager.delete(CartSchema, { id });
  },
};
