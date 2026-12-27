import type { CurrentUser } from "@/modules/identity";
import { getDataSource } from "@/shared/db/data-source";
import type { EventHandler } from "@/shared/events";
import { makeFunnel } from "./application/funnel";
import type { FunnelStep } from "./domain/funnel";
import { typeormFunnelRepository } from "./infra/funnel.repository";

export { funnelSchemas } from "./infra/funnel.schema";
export {
  FUNNEL_LABELS,
  FUNNEL_STEPS,
  formatRate,
  isCountedView,
  type FunnelReport,
  type FunnelRow,
  type FunnelStep,
} from "./domain/funnel";

const funnel = makeFunnel({
  repository: typeormFunnelRepository,
  read: async () => (await getDataSource()).manager,
  write: async (run) => (await getDataSource()).transaction(run),
});

/** Conta uma etapa vista no site (chame dentro de `after()`); nunca lança. */
export const countFunnelStep = (
  step: Extract<
    FunnelStep,
    "produto_visto" | "item_adicionado" | "checkout_aberto"
  >,
) => funnel.count(step);

/** Handlers do worker: pedido criado, pagamento gerado e pago. */
export const funnelHandlers = (): EventHandler[] => funnel.handlers();

/** Só ADMIN: funil dos últimos `days` dias (painel do /adm). */
export const getFunnelSummary = (user: CurrentUser, days: number) =>
  funnel.summary(user, days);
