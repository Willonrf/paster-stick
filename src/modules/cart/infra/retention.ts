import type { EntityManager } from "typeorm";

/** O cookie `ps_cart` vale 60 dias (política de cookies): o carrinho também. */
export const ABANDONED_CART_DAYS = 60;

/**
 * Apaga carrinhos anônimos (sem conta) parados há mais de 60 dias; os itens
 * saem em cascata. O carrinho de uma conta fica: é dela enquanto existir.
 */
export async function purgeAbandonedCarts(
  manager: EntityManager,
  days = ABANDONED_CART_DAYS,
): Promise<number> {
  const [, affected] = (await manager.query(
    `DELETE FROM carts
      WHERE customer_id IS NULL AND updated_at < now() - make_interval(days => $1)`,
    [days],
  )) as [unknown, number];
  return affected;
}
