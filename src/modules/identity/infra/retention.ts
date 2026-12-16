import type { EntityManager } from "typeorm";

/**
 * Retenção do que a autenticação deixa para trás (LGPD, minimização): links
 * de e-mail vencidos (confirmação, senha nova, link mágico), falhas de login
 * que já não contam para o bloqueio (mais de um dia, sem bloqueio em vigor) e
 * sessões vencidas há mais de 6 meses. A sessão guarda IP, data e hora do
 * acesso: o Marco Civil da Internet (Lei 12.965/2014, art. 15) manda guardar
 * esses registros por 6 meses, então ela não sai antes disso. Devolve quantas
 * linhas saíram de cada tabela.
 */
export async function purgeExpiredAuthData(manager: EntityManager) {
  const run = async (sql: string) =>
    ((await manager.query(sql)) as [unknown, number])[1];
  return {
    sessions: await run(
      `DELETE FROM sessions WHERE expires_at < now() - interval '6 months'`,
    ),
    verifications: await run(
      `DELETE FROM verifications WHERE expires_at < now()`,
    ),
    loginFailures: await run(
      `DELETE FROM login_failures
        WHERE last_failure_at < now() - interval '1 day'
          AND (locked_until IS NULL OR locked_until < now())`,
    ),
  };
}
