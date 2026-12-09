import { authorize, type CurrentUser } from "@/modules/identity";
import {
  ADMIN_PAGE_SIZE,
  type AdminOrderFilters,
} from "../domain/admin-filters";
import { OrderConflictError, OrderError } from "../domain/errors";
import { orderTimeline } from "../domain/status";
import type { InvoiceIssuer, OrderingDeps, RecordAuditLog } from "./ports";
import { changeStatus } from "./transitions";

/** Quem vê os pedidos no /adm; registrar a nota fiscal é só do ADMIN. */
const STAFF = ["ADMIN", "OPERADOR_PRODUCAO"] as const;

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/** Casos de uso do /adm/pedidos: leitura pela equipe, transições auditadas. */
export function makeOrderAdmin(
  deps: OrderingDeps & {
    invoiceIssuer: InvoiceIssuer;
    recordAuditLog: RecordAuditLog;
  },
) {
  const { repository, read, write } = deps;
  const clock = deps.now ?? (() => new Date());

  return {
    /**
     * Vendas desde `since` (pedidos pagos e não cancelados nem
     * reembolsados), com ticket médio. Só ADMIN.
     */
    async sales(actor: CurrentUser, since: Date) {
      authorize(actor, ["ADMIN"]);
      const sold = await repository.salesSince(await read(), since);
      return {
        ...sold,
        averageTicketCents:
          sold.orders > 0 ? Math.round(sold.revenueCents / sold.orders) : 0,
      };
    },

    /** Quantos pedidos há em cada status agora (painel da equipe). */
    async statusCounts(actor: CurrentUser) {
      authorize(actor, STAFF);
      return repository.countByStatus(await read());
    },

    async list(actor: CurrentUser, filters: AdminOrderFilters) {
      authorize(actor, STAFF);
      return repository.listForAdmin(await read(), filters, ADMIN_PAGE_SIZE);
    },

    /** Pedido com histórico completo (quem, quando, motivo); null se não existe. */
    async get(actor: CurrentUser, id: string) {
      authorize(actor, STAFF);
      if (!isUuid(id)) return null;
      const manager = await read();
      const order = await repository.find(manager, id);
      if (!order) return null;
      const history = await repository.history(manager, id);
      return {
        ...order,
        history,
        timeline: orderTimeline(order.status, history),
      };
    },

    /** ENVIADO → ENTREGUE, confirmado pela equipe (sem webhook da transportadora no MVP). */
    async markDelivered(
      actor: CurrentUser,
      input: { orderId: string; version: number },
    ) {
      authorize(actor, STAFF);
      if (!isUuid(input.orderId))
        throw new OrderError("Pedido não encontrado.");
      return write(async (manager) => {
        const order = await repository.find(manager, input.orderId);
        if (!order) throw new OrderError("Pedido não encontrado.");
        if (order.version !== input.version) {
          throw new OrderConflictError(order.id);
        }
        if (order.status !== "ENVIADO") {
          throw new OrderError(
            "Só pedidos enviados podem ser marcados como entregues.",
          );
        }
        const updated = await changeStatus(deps, manager, order, "ENTREGUE", {
          actorId: actor.id,
          at: clock(),
        });
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "ordering.entrega_confirmada",
          entityType: "order",
          entityId: order.id,
          before: { status: order.status },
          after: { status: updated.status },
        });
        return updated;
      });
    },

    /**
     * Registra a NF-e e leva o pedido de PAGO a FATURADO (N1): só aqui ele vira
     * pedido de impressão (`pedido.faturado`). `version` é a que a equipe viu:
     * se outra ação mudou o pedido antes, nada é gravado.
     */
    async registerInvoice(
      actor: CurrentUser,
      input: { orderId: string; version: number; number: string; key: string },
    ) {
      authorize(actor, ["ADMIN"]);
      if (!isUuid(input.orderId))
        throw new OrderError("Pedido não encontrado.");
      return write(async (manager) => {
        const order = await repository.find(manager, input.orderId);
        if (!order) throw new OrderError("Pedido não encontrado.");
        if (order.version !== input.version) {
          throw new OrderConflictError(order.id);
        }
        if (order.status !== "PAGO") {
          throw new OrderError(
            "Só pedidos com pagamento confirmado recebem nota fiscal.",
          );
        }
        const at = clock();
        const invoice = await deps.invoiceIssuer.issue(order, input, at);
        if (await repository.invoiceKeyInUse(manager, invoice.key)) {
          throw new OrderError(
            "Essa nota fiscal já está registrada em outro pedido.",
          );
        }
        const updated = await changeStatus(deps, manager, order, "FATURADO", {
          actorId: actor.id,
          reason: `NF-e nº ${invoice.number}`,
          at,
          patch: { invoice },
        });
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "ordering.nota_fiscal_registrada",
          entityType: "order",
          entityId: order.id,
          before: { status: order.status },
          after: {
            status: updated.status,
            invoiceNumber: invoice.number,
            invoiceKey: invoice.key,
          },
        });
        return updated;
      });
    },
  };
}
