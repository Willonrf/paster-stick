/** Atraso antes da próxima tentativa: exponencial com teto (1s, 2s, 4s… até `maxMs`). */
export function retryDelayMs(
  attempts: number,
  baseMs = 1_000,
  maxMs = 3_600_000,
) {
  if (!Number.isInteger(attempts) || attempts < 1) {
    throw new RangeError(`Tentativas inválidas: ${attempts}`);
  }
  return Math.min(maxMs, baseMs * 2 ** (attempts - 1));
}
