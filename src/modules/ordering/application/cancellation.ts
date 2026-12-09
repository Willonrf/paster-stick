import type { EntityManager } from "typeorm";
import {
  authorize,
  requireRecentLogin,
  type CurrentUser,
} from "@/modules/identity";
import { OrderConflictError, OrderError } from "../domain/errors";
import type { Order } from "../domain/order";
import { CANCELLABLE } from "../domain/status";
import type { OrderingDeps, PrintingPort, RecordAuditLog } from "./ports";
import { changeStatus } from "./transitions";

const STAFF = ["ADMIN", "OPERADOR_PRODUCAO"] as const;
const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** O cliente pode cancelar até a impressão começar (N10). */
export const CUSTOMER_CANCEL_REASON = "Cancelado pelo cliente.";

/**
 * Cancelamento (N10): livre até a impressão começar, pelo cliente ou pela
 * equipe. Publica `pedido.cancelado` na mesma transação; reembolso, fila de
 * impressão e cupom são compensados pelos handlers dos outros módulos.
 */
export function makeCancellation(
  deps: OrderingDeps & {
    printing: PrintingPort;
    recordAuditLog: RecordAuditLog;
  },
) {
  const { repository, write, printing } = deps;
  const clock = deps.now ?? (() => new Date());

  async function cancel(
    input: { orderId: string; version: number },
    context: {
      actorId: string;
      reason: string;
      /** Cliente só cancela o próprio pedido (outro é tratado como inexistente). */
      ownerId?: string;
      /** Na mesma transação (auditoria da equipe). */
      onCanceled?: (
        manager: EntityManager,
        before: Order,
        after: Order,
      ) => Promise<void>;
    },
  ) {
    if (!isUuid(input.orderId)) throw new OrderError("Pedido não encontrado.");
    // A produção é consultada antes (outra conexão); o status é conferido de
    // novo na transação, com a versão que a pessoa viu
    const started = await printing.hasStarted(input.orderId);
    return write(async (manager) => {
      const order = await repository.find(manager, input.orderId);
      if (!order || (context.ownerId && order.customerId !== context.ownerId)) {
        throw new OrderError("Pedido não encontrado.");
      }
      if (order.version !== input.version) {
        throw new OrderConflictError(order.id);
      }
      if (!CANCELLABLE.includes(order.status) || started) {
        throw new OrderError(
          "Este pedido não pode mais ser cancelado: a impressão já começou. Fale com o atendimento.",
        );
      }
      const updated = await changeStatus(deps, manager, order, "CANCELADO", {
        actorId: context.actorId,
        reason: context.reason,
        at: clock(),
      });
      await context.onCanceled?.(manager, order, updated);
      return updated;
    });
  }

  return {
    /** O cliente cancela o próprio pedido; o reembolso sai pelo mesmo meio. */
    async byCustomer(
      user: CurrentUser,
      input: { orderId: string; version: number },
    ) {
      authorize(user, "conta");
      return cancel(input, {
        actorId: user.id,
        ownerId: user.id,
        reason: CUSTOMER_CANCEL_REASON,
      });
    },

    /** A equipe cancela com motivo (3 a 300 caracteres), auditado. */
    async byStaff(
      actor: CurrentUser,
      input: { orderId: string; version: number; reason: string },
    ) {
      authorize(actor, STAFF);
      // Pode reembolsar: pede login recente
      requireRecentLogin(actor, clock());
      const reason = input.reason.trim();
      if (reason.length < 3 || reason.length > 300) {
        throw new OrderError(
          "Informe o motivo do cancelamento (3 a 300 caracteres).",
        );
      }
      return cancel(input, {
        actorId: actor.id,
        reason,
        onCanceled: (manager, before, after) =>
          deps.recordAuditLog(manager, {
            actorId: actor.id,
            action: "ordering.pedido_cancelado",
            entityType: "order",
            entityId: before.id,
            before: { status: before.status },
            after: {
              status: after.status,
              reason,
              paid: before.paymentId !== null,
            },
          }),
      });
    },
  };
}
