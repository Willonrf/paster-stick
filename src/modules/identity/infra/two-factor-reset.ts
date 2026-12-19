import type { EntityManager } from "typeorm";
import type { RecordAuditLog } from "../application/ports";

export class TwoFactorResetError extends Error {
  name = "TwoFactorResetError";
}

interface Row {
  id: string;
  email: string;
  roles: string[];
  two_factor_enabled: boolean | null;
}

const byEmail = async (manager: EntityManager, email: string) =>
  (
    (await manager.query(
      `SELECT id, email, roles, two_factor_enabled FROM users WHERE lower(email) = lower($1)`,
      [email.trim()],
    )) as Row[]
  )[0];

/**
 * Recuperação de quem perdeu o autenticador e os códigos de recuperação
 * (npm run identity:reset-2fa). Só outro ADMIN com 2FA pode pedir: tira o 2FA,
 * encerra as sessões e grava na auditoria quem fez. Na entrada seguinte, a
 * pessoa da equipe ativa o 2FA de novo (o /adm exige). Com `passwordLink`
 * (AS6: perdeu também a senha), a auditoria registra que o link de senha
 * nova vai junto; quem chama envia depois da transação.
 */
export async function resetTwoFactor(
  manager: EntityManager,
  recordAuditLog: RecordAuditLog,
  input: {
    email: string;
    adminEmail: string;
    reason: string;
    passwordLink?: boolean;
  },
) {
  const reason = input.reason.trim();
  if (reason.length < 10) {
    throw new TwoFactorResetError(
      "Explique o motivo (ex.: como a identidade foi conferida).",
    );
  }
  const [target, admin] = [
    await byEmail(manager, input.email),
    await byEmail(manager, input.adminEmail),
  ];
  if (!target) throw new TwoFactorResetError("Usuário não encontrado.");
  if (!admin?.roles.includes("ADMIN") || !admin.two_factor_enabled) {
    throw new TwoFactorResetError(
      "Quem autoriza precisa ser ADMIN com o 2FA ativo.",
    );
  }
  if (admin.id === target.id) {
    throw new TwoFactorResetError(
      "Outro ADMIN precisa autorizar: ninguém redefine o próprio 2FA.",
    );
  }
  if (!target.two_factor_enabled) {
    if (!input.passwordLink) {
      throw new TwoFactorResetError("Este usuário não tem 2FA ativo.");
    }
    // 2FA já tirado (o link anterior venceu): só autoriza um link novo
    await recordAuditLog(manager, {
      actorId: admin.id,
      action: "identity.link_de_senha_autorizado",
      entityType: "user",
      entityId: target.id,
      after: { reason },
    });
    return { sessionsRevoked: 0, user: { id: target.id, email: target.email } };
  }
  await manager.query(`DELETE FROM two_factors WHERE user_id = $1`, [
    target.id,
  ]);
  await manager.query(
    `UPDATE users SET two_factor_enabled = false, updated_at = now() WHERE id = $1`,
    [target.id],
  );
  // Vence as sessões em vez de apagar: são registro de acesso (Marco Civil)
  const [, sessions] = (await manager.query(
    `UPDATE sessions SET expires_at = now() - interval '1 minute', updated_at = now()
      WHERE user_id = $1 AND expires_at > now()`,
    [target.id],
  )) as [unknown, number];
  await recordAuditLog(manager, {
    actorId: admin.id,
    action: "identity.segundo_fator_redefinido",
    entityType: "user",
    entityId: target.id,
    before: { twoFactorEnabled: true },
    after: {
      twoFactorEnabled: false,
      sessionsRevoked: sessions,
      passwordLink: input.passwordLink === true,
      reason,
    },
  });
  return {
    sessionsRevoked: sessions,
    user: { id: target.id, email: target.email },
  };
}
