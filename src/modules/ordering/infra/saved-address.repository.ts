import type { EntityManager } from "typeorm";
import type { SavedAddressRepository } from "../application/address-book";
import type { ShippingAddress } from "../domain/order";

interface Row {
  id: string;
  label: string | null;
  address: ShippingAddress;
  is_default: boolean;
  created_at: Date;
}

const affected = (result: unknown) => (result as [unknown, number])[1];

export const sqlSavedAddressRepository: SavedAddressRepository = {
  async list(manager, customerId) {
    const rows: Row[] = await manager.query(
      `SELECT id, label, address, is_default, created_at FROM saved_addresses
        WHERE customer_id = $1`,
      [customerId],
    );
    return rows.map((row) => ({
      id: row.id,
      label: row.label,
      address: row.address,
      isDefault: row.is_default,
      createdAt: row.created_at,
    }));
  },

  async lock(manager: EntityManager, customerId) {
    // Trava por cliente (até o fim da transação): dois envios ao mesmo tempo
    // não passam juntos do limite
    await manager.query(
      `SELECT pg_advisory_xact_lock(hashtext('saved_addresses:' || $1))`,
      [customerId],
    );
  },

  async insert(manager, customerId, input) {
    const [row]: { id: string }[] = await manager.query(
      `INSERT INTO saved_addresses (customer_id, label, address)
       VALUES ($1, $2, $3) RETURNING id`,
      [customerId, input.label, JSON.stringify(input.address)],
    );
    return row.id;
  },

  async update(manager, customerId, id, input) {
    return (
      affected(
        await manager.query(
          `UPDATE saved_addresses SET label = $3, address = $4, updated_at = now()
            WHERE id = $1 AND customer_id = $2`,
          [id, customerId, input.label, JSON.stringify(input.address)],
        ),
      ) > 0
    );
  },

  async remove(manager, customerId, id) {
    return (
      affected(
        await manager.query(
          `DELETE FROM saved_addresses WHERE id = $1 AND customer_id = $2`,
          [id, customerId],
        ),
      ) > 0
    );
  },

  async setDefault(manager, customerId, id) {
    const owned: unknown[] = await manager.query(
      `SELECT 1 FROM saved_addresses WHERE id = $1 AND customer_id = $2`,
      [id, customerId],
    );
    if (owned.length === 0) return false;
    // Em dois passos: o índice único parcial não aceita dois padrões nem por
    // um instante dentro do mesmo UPDATE
    await manager.query(
      `UPDATE saved_addresses SET is_default = false
        WHERE customer_id = $1 AND is_default AND id <> $2`,
      [customerId, id],
    );
    await manager.query(
      `UPDATE saved_addresses SET is_default = true WHERE id = $1`,
      [id],
    );
    return true;
  },
};
