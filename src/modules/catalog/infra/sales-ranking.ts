import { topSellingProductIds } from "@/modules/ordering";
import type { SalesRanking } from "../application/ports";

/** Ranking a partir dos pedidos pagos (API pública do módulo ordering). */
export const orderingSalesRanking: SalesRanking = {
  // Embrulhada: os módulos se carregam em ciclo pelo registro de entidades
  topProductIds: (since, limit) => topSellingProductIds(since, limit),
};
