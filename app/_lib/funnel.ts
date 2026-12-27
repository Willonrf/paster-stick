import { headers } from "next/headers";
import { after } from "next/server";
import { countFunnelStep, isCountedView } from "@/modules/funnel";

/**
 * Conta a visita de uma página do funil (U1) depois da resposta, sem cookie:
 * só visitas de pessoas (sem pré-busca, nova renderização de action ou robô).
 */
export async function countPageView(
  step: Parameters<typeof countFunnelStep>[0],
) {
  const requestHeaders = await headers();
  if (!isCountedView((name) => requestHeaders.get(name))) return;
  after(() => countFunnelStep(step));
}
