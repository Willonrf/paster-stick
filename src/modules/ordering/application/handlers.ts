import type { EntityManager } from "typeorm";
import type { EventBus, EventHandler } from "@/shared/events";
import { OrderError } from "../domain/errors";
import type { Order } from "../domain/order";
import type { OrderRepository } from "./ports";
import { changeStatus } from "./transitions";

/** Payload dos eventos `pagamento.*` v1 (publicados pelo módulo payment). */
interface PagamentoV1 {
  paymentId: string;
  orderId: string;
  amountCents: number;
  /** REEMBOLSADO ou ESTORNADO (chargeback) em `pagamento.reembolsado`. */
  status?: string;
}

/** Payload de `impressao.*` v1 (publicados pelo módulo production). */
interface ImpressaoV1 {
  orderId: string;
  actorId: string;
  /** Só em `impressao.concluida`: todos os itens do pedido prontos. */
  orderCompleted?: boolean;
}

/** Payload de `pedido.enviado` v1 (publicado pelo módulo shipping). */
interface PedidoEnviadoV1 {
  orderId: string;
  trackingCode: string;
  actorId: string;
}

/** A saga da compra do lado do pedido: reage ao pagamento, à produção e ao envio. */
export function makeOrderingHandlers(deps: {
  repository: OrderRepository;
  events: EventBus;
  now?: () => Date;
}): EventHandler<PagamentoV1 | ImpressaoV1>[] {
  const clock = deps.now ?? (() => new Date());

  async function load(
    manager: EntityManager,
    event: { version: number; type: string; payload: { orderId: string } },
  ) {
    if (event.version !== 1) {
      throw new Error(`${event.type} v${event.version} não suportado`);
    }
    const order = await deps.repository.find(manager, event.payload.orderId);
    if (!order) throw new Error(`Pedido ${event.payload.orderId} não existe`);
    return order;
  }

  /** CRIADO → AGUARDANDO_PAGAMENTO (cobrança gerada); nos demais, nada muda. */
  const awaitPayment = async (manager: EntityManager, order: Order) =>
    order.status === "CRIADO"
      ? changeStatus(deps, manager, order, "AGUARDANDO_PAGAMENTO", {
          actorId: null,
          at: clock(),
        })
      : order;

  /**
   * FATURADO → EM_PRODUCAO quando o primeiro item vai para a impressora; nos
   * demais status (já em produção, ou cancelado no meio), nada muda.
   */
  const startProduction = async (
    manager: EntityManager,
    order: Order,
    actorId: string,
  ) =>
    order.status === "FATURADO"
      ? changeStatus(deps, manager, order, "EM_PRODUCAO", {
          actorId,
          at: clock(),
        })
      : order;

  const handlers: EventHandler<PagamentoV1>[] = [
    {
      name: "ordering.cobranca_gerada",
      eventType: "pagamento.criado",
      async handle(event, manager) {
        await awaitPayment(manager, await load(manager, event));
      },
    },
    {
      name: "ordering.pagamento_aprovado",
      eventType: "pagamento.aprovado",
      async handle(event, manager) {
        const order = await load(manager, event);
        const { paymentId } = event.payload;
        if (order.paymentId === paymentId) return; // já aplicado
        // Pago enquanto o cliente cancelava: o payment reembolsa sozinho
        if (order.status === "CANCELADO") return;
        // O valor vem do pedido, mas o pago é conferido (defesa em profundidade)
        if (event.payload.amountCents !== order.totalCents) {
          throw new OrderError(
            `Pagamento ${paymentId} de ${event.payload.amountCents} centavos não confere com o total do pedido #${order.number} (${order.totalCents}): reembolse.`,
          );
        }
        if (
          order.status !== "CRIADO" &&
          order.status !== "AGUARDANDO_PAGAMENTO"
        ) {
          // Pago depois de expirar, ou segundo pagamento do mesmo pedido:
          // fica na dead letter para a equipe reembolsar (Sprint 5).
          throw new OrderError(
            `Pagamento ${paymentId} aprovado para o pedido #${order.number} em ${order.status}: reembolse.`,
          );
        }
        const at = clock();
        await changeStatus(
          deps,
          manager,
          await awaitPayment(manager, order),
          "PAGO",
          { actorId: null, at, patch: { paidAt: at, paymentId } },
        );
      },
    },
    {
      // O cliente pode tentar de novo (outro cartão ou Pix) até o prazo
      name: "ordering.pagamento_recusado",
      eventType: "pagamento.recusado",
      async handle(event, manager) {
        await awaitPayment(manager, await load(manager, event));
      },
    },
  ];

  const production: EventHandler<ImpressaoV1>[] = [
    {
      name: "ordering.producao_iniciada",
      eventType: "impressao.iniciada",
      async handle(event, manager) {
        const order = await load(manager, event);
        await startProduction(manager, order, event.payload.actorId);
      },
    },
    {
      name: "ordering.producao_concluida",
      eventType: "impressao.concluida",
      async handle(event, manager) {
        if (!event.payload.orderCompleted) return;
        const order = await load(manager, event);
        // A ordem de entrega dos eventos não é garantida: passa por EM_PRODUCAO
        const started = await startProduction(
          manager,
          order,
          event.payload.actorId,
        );
        if (started.status !== "EM_PRODUCAO") return; // cancelado, ou já pronto
        await changeStatus(deps, manager, started, "PRONTO_PARA_ENVIO", {
          actorId: event.payload.actorId,
          reason: "Todos os adesivos impressos e conferidos.",
          at: clock(),
        });
      },
    },
  ];

  /**
   * Pagamento devolvido. Se fomos nós (cancelamento), o pedido já está
   * CANCELADO e nada muda. Reembolso feito fora (painel do Mercado Pago) ou
   * chargeback leva PAGO/FATURADO a REEMBOLSADO. Depois da impressão não há
   * transição: vai para a dead letter para a equipe decidir.
   */
  const refunded: EventHandler<PagamentoV1> = {
    name: "ordering.pagamento_reembolsado",
    eventType: "pagamento.reembolsado",
    async handle(event, manager) {
      const order = await load(manager, event);
      if (order.status === "CANCELADO" || order.status === "REEMBOLSADO") {
        return;
      }
      if (order.paymentId !== event.payload.paymentId) {
        throw new OrderError(
          `Pagamento ${event.payload.paymentId} devolvido não é o que pagou o pedido #${order.number}: confira no Mercado Pago.`,
        );
      }
      if (order.status !== "PAGO" && order.status !== "FATURADO") {
        throw new OrderError(
          `Pagamento do pedido #${order.number} devolvido no Mercado Pago com o pedido em ${order.status}: confira a produção e o envio.`,
        );
      }
      await changeStatus(deps, manager, order, "REEMBOLSADO", {
        actorId: null,
        reason:
          event.payload.status === "ESTORNADO"
            ? "Contestação (chargeback) no cartão."
            : "Reembolso registrado no Mercado Pago.",
        at: clock(),
      });
    },
  };

  const shipping: EventHandler<PedidoEnviadoV1> = {
    name: "ordering.pedido_enviado",
    eventType: "pedido.enviado",
    async handle(event, manager) {
      const order = await load(manager, event);
      const { trackingCode, actorId } = event.payload;
      if (order.trackingCode === trackingCode) return; // já aplicado
      await changeStatus(deps, manager, order, "ENVIADO", {
        actorId,
        at: clock(),
        patch: { trackingCode },
      });
    },
  };

  // LGPD: a conta foi excluída; o pedido fica (obrigação legal), sem o e-mail
  const anonymized: EventHandler<{ userId: string; anonymizedEmail: string }> =
    {
      name: "ordering.anonimiza_cliente",
      eventType: "usuario.anonimizado",
      async handle(event, manager) {
        if (event.version !== 1) {
          throw new Error(`${event.type} v${event.version} não suportado`);
        }
        await deps.repository.anonymizeCustomer(
          manager,
          event.payload.userId,
          event.payload.anonymizedEmail,
        );
      },
    };

  return [
    ...handlers,
    refunded,
    ...production,
    shipping,
    anonymized,
  ] as EventHandler<PagamentoV1 | ImpressaoV1>[];
}
