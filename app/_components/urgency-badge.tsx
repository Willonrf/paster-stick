import type { Urgency } from "@/modules/support";

/** Selo do prazo: alerta no 4º dia, vencido no 5º (Decreto 7.962/2013). */
export function UrgencyBadge({ urgency }: { urgency: Urgency | null }) {
  if (urgency === "vencido") {
    return <span className="badge badge-late">Prazo vencido</span>;
  }
  if (urgency === "alerta") {
    return <span className="badge">Vence em 1 dia</span>;
  }
  return null;
}
