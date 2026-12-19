import type { EntityManager } from "typeorm";
import { describeDevice } from "../domain/device";

/** Um acesso aberto da conta (sessão do Better Auth), sem o token. */
export interface Device {
  id: string;
  /** "Chrome no Windows" */
  description: string;
  signedInAt: Date;
  /** Atualizado quando a sessão é renovada (no máximo uma vez por dia). */
  lastUsedAt: Date;
  /** É o aparelho desta requisição. */
  current: boolean;
}

/**
 * AS4: aparelhos conectados em /conta/seguranca. As consultas sempre filtram
 * pelo dono: o id de uma sessão de outra pessoa não encontra nada (IDOR).
 * Desconectar faz a sessão vencer agora, sem apagar a linha: o registro de
 * acesso (IP, data) fica os 6 meses do Marco Civil (job de retenção).
 */
export const sqlDevices = {
  async list(
    manager: EntityManager,
    userId: string,
    currentId: string,
  ): Promise<Device[]> {
    const rows: {
      id: string;
      user_agent: string | null;
      created_at: Date;
      updated_at: Date;
    }[] = await manager.query(
      `SELECT id, user_agent, created_at, updated_at FROM sessions
        WHERE user_id = $1 AND expires_at > now()
        ORDER BY (id = $2) DESC, updated_at DESC`,
      [userId, currentId],
    );
    return rows.map((row) => ({
      id: row.id,
      description: describeDevice(row.user_agent),
      signedInAt: row.created_at,
      lastUsedAt: row.updated_at,
      current: row.id === currentId,
    }));
  },

  /*
   * Vencer, não apagar: a sessão é registro de acesso (Marco Civil). Vence um
   * minuto antes do relógio do banco: o Better Auth compara com o relógio do
   * servidor do site, que pode estar um pouco atrás.
   */

  /** Encerra um acesso da própria conta (não o atual: para ele, "Sair"). */
  async signOut(
    manager: EntityManager,
    userId: string,
    currentId: string,
    sessionId: string,
  ): Promise<boolean> {
    const [, affected]: [unknown, number] = await manager.query(
      `UPDATE sessions SET expires_at = now() - interval '1 minute', updated_at = now()
        WHERE id = $1 AND user_id = $2 AND id <> $3 AND expires_at > now()`,
      [sessionId, userId, currentId],
    );
    return affected > 0;
  },

  /** Encerra todos os acessos da conta menos o atual; devolve quantos. */
  async signOutOthers(
    manager: EntityManager,
    userId: string,
    currentId: string,
  ): Promise<number> {
    const [, affected]: [unknown, number] = await manager.query(
      `UPDATE sessions SET expires_at = now() - interval '1 minute', updated_at = now()
        WHERE user_id = $1 AND id <> $2 AND expires_at > now()`,
      [userId, currentId],
    );
    return affected;
  },
};
