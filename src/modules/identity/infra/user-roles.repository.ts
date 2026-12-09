import type { UserRolesRepository } from "../application/ports";
import { parseRoles } from "../domain/roles";

// A tabela users pertence ao Better Auth: acesso por SQL, sem EntitySchema
// (um EntitySchema parcial faria o migration:generate apagar colunas dele).
export const sqlUserRolesRepository: UserRolesRepository = {
  async findRoles(manager, userId) {
    const rows: { roles: unknown }[] = await manager.query(
      "SELECT roles FROM users WHERE id = $1",
      [userId],
    );
    return rows.length ? parseRoles(rows[0].roles) : null;
  },
  async findIdByEmail(manager, email) {
    const rows: { id: string }[] = await manager.query(
      "SELECT id FROM users WHERE email = $1",
      [email.trim().toLowerCase()],
    );
    return rows[0]?.id ?? null;
  },
  async findCreatedAt(manager, userId) {
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return null;
    const rows: { created_at: Date }[] = await manager.query(
      "SELECT created_at FROM users WHERE id = $1",
      [userId],
    );
    return rows[0]?.created_at ?? null;
  },
  async findNames(manager, userIds) {
    const ids = [...new Set(userIds)].filter((id) =>
      /^[0-9a-f-]{36}$/i.test(id),
    );
    if (!ids.length) return new Map();
    const rows: { id: string; name: string; email: string }[] =
      await manager.query(
        "SELECT id, name, email FROM users WHERE id = ANY($1::uuid[])",
        [ids],
      );
    return new Map(rows.map((r) => [r.id, { name: r.name, email: r.email }]));
  },
  async findByRole(manager, role) {
    return manager.query(
      "SELECT id, name, email FROM users WHERE roles ? $1 ORDER BY created_at",
      [role],
    );
  },
  async setRoles(manager, userId, roles) {
    await manager.query(
      "UPDATE users SET roles = $1::jsonb, updated_at = now() WHERE id = $2",
      [JSON.stringify(roles), userId],
    );
  },
};
