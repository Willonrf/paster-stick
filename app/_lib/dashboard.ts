/** Períodos do painel do /adm (dias), na ordem dos atalhos. */
export const DASHBOARD_PERIODS = [7, 30, 90] as const;
export type DashboardPeriod = (typeof DASHBOARD_PERIODS)[number];

/** `?periodo=7` → 7; ausente ou inválido → 30 dias. */
export function parsePeriod(raw: unknown): DashboardPeriod {
  const value = Number(Array.isArray(raw) ? raw[0] : raw);
  return (DASHBOARD_PERIODS as readonly number[]).includes(value)
    ? (value as DashboardPeriod)
    : 30;
}

/** Início do período: `days` dias antes de `now`. */
export const periodStart = (days: number, now: Date) =>
  new Date(now.getTime() - days * 86_400_000);
