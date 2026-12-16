import type { AccountRepository } from "../application/ports";
import { parseRoles } from "../domain/roles";

// Tabelas do Better Auth: acesso por SQL (ver user-roles.repository.ts).
export const sqlAccountRepository: AccountRepository = {
  async find(manager, userId) {
    const rows: {
      id: string;
      name: string;
      email: string;
      email_verified: boolean;
      created_at: Date;
      roles: unknown;
      two_factor_enabled: boolean;
    }[] = await manager.query(
      `SELECT id, name, email, email_verified, created_at, roles, two_factor_enabled
         FROM users WHERE id = $1`,
      [userId],
    );
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      email: row.email,
      emailVerified: row.email_verified,
      createdAt: row.created_at,
      roles: parseRoles(row.roles),
      twoFactorEnabled: row.two_factor_enabled,
    };
  },

  async anonymize(manager, userId, { name, email, at }) {
    const [{ email: previous }]: { email: string }[] = await manager.query(
      `SELECT email FROM users WHERE id = $1 FOR UPDATE`,
      [userId],
    );
    await manager.query(
      `UPDATE users
          SET name = $2, email = $3, image = NULL, email_verified = false,
              two_factor_enabled = false, roles = '["CLIENTE"]'::jsonb,
              anonymized_at = $4, updated_at = $4
        WHERE id = $1`,
      [userId, name, email, at],
    );
    // Sem senha e 2FA: ninguém entra mais na conta
    for (const table of ["accounts", "two_factors"]) {
      await manager.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
    }
    // As sessões vencem agora, mas ficam: são registro de acesso (IP, data e
    // hora) que o Marco Civil (art. 15) manda guardar 6 meses; o job de
    // retenção as apaga depois disso
    await manager.query(
      `UPDATE sessions SET expires_at = $2, updated_at = $2
        WHERE user_id = $1 AND expires_at > $2`,
      [userId, at],
    );
    // Links mágicos ainda válidos levam o e-mail antigo no valor
    await manager.query(
      `DELETE FROM verifications WHERE position(lower($1) in lower(value)) > 0`,
      [previous],
    );
  },
};
