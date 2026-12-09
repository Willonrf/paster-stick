/**
 * Bloqueio progressivo do login por senha, por conta (e-mail). As primeiras
 * `FREE_ATTEMPTS` falhas seguidas passam; a partir daí cada falha bloqueia a
 * conta por um tempo que dobra (1, 2, 4… min, até 1 h). Acertar a senha zera,
 * e falhas de mais de um dia atrás deixam de contar.
 * Vale também para e-mail sem conta, para a resposta não revelar quem existe.
 */
export const FREE_ATTEMPTS = 5;
export const FIRST_LOCK_SECONDS = 60;
export const MAX_LOCK_SECONDS = 3600;

/** Segundos de bloqueio depois de `failures` falhas seguidas (0 = livre). */
export function lockSecondsAfter(failures: number): number {
  if (failures < FREE_ATTEMPTS) return 0;
  return Math.min(
    FIRST_LOCK_SECONDS * 2 ** (failures - FREE_ATTEMPTS),
    MAX_LOCK_SECONDS,
  );
}

export function lockedMessage(lockedUntil: Date, now: Date): string {
  const minutes = Math.max(
    1,
    Math.ceil((lockedUntil.getTime() - now.getTime()) / 60_000),
  );
  return `Muitas tentativas erradas nesta conta. Tente de novo em ${minutes} min ou entre por link mágico.`;
}
