import { createHash } from "node:crypto";
import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { EventBus, NewEvent } from "@/shared/events";
import { PaymentError } from "../domain/errors";
import {
  CARD_ATTEMPTS_PER_HOUR,
  CARD_ATTEMPTS_PER_ORDER,
  assertInstallmentSettings,
  installmentsAllowed,
  isDebitCard,
  type InstallmentSettings,
  PAGAMENTO_CRIADO,
  splitName,
  statusEvent,
  type Payment,
} from "../domain/payment";
import type { PagamentoV1 } from "../events";
import type {
  CardData,
  ChargeDetails,
  GatewayPayment,
  OrderForPayment,
  OrderPort,
  PaymentGateway,
  PaymentRepository,
  PaymentSettingsRepository,
} from "./ports";
import { loggerFor } from "@/shared/log";

const log = loggerFor("payment");

const PAYABLE = ["CRIADO", "AGUARDANDO_PAGAMENTO"];

export function makePayments(deps: {
  gateway: PaymentGateway;
  orders: OrderPort;
  repository: PaymentRepository;
  events: EventBus;
  settings: PaymentSettingsRepository;
  recordAuditLog: (
    manager: EntityManager,
    entry: {
      actorId: string | null;
      action: string;
      entityType: string;
      entityId: string;
      before?: Record<string, unknown> | null;
      after?: Record<string, unknown> | null;
    },
  ) => Promise<void>;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}) {
  const { gateway, orders, repository, write, read } = deps;
  const clock = deps.now ?? (() => new Date());

  /**
   * Grava o pagamento informado pelo gateway e publica os eventos da mudança,
   * na mesma transação. Idempotente por `provider_payment_id`: a linha fica
   * travada e nada é publicado se o status não mudou.
   */
  const record = async (gp: GatewayPayment, order: OrderForPayment) => {
    const { current, inserted, changed } = await write(async (manager) => {
      const { payment, inserted } = await repository.lockOrInsert(manager, {
        orderId: order.id,
        customerId: order.customerId,
        provider: gateway.provider,
        providerPaymentId: gp.providerPaymentId,
        method: gp.method,
        status: gp.status,
        statusDetail: gp.statusDetail,
        amountCents: gp.amountCents,
        installments: gp.installments,
        pixCode: gp.pixCode,
        expiresAt: gp.expiresAt,
        raw: gp.raw,
      });
      const previous = inserted ? null : payment.status;
      if (!inserted && previous !== gp.status) {
        await repository.updateStatus(manager, payment.id, {
          status: gp.status,
          statusDetail: gp.statusDetail,
          raw: gp.raw,
        });
      }
      const current = {
        ...payment,
        status: gp.status,
        statusDetail: gp.statusDetail,
      };
      const payload: PagamentoV1 = {
        paymentId: payment.id,
        orderId: order.id,
        orderNumber: order.number,
        customerId: order.customerId,
        email: order.customerEmail,
        name: order.customerName,
        method: current.method,
        status: current.status,
        statusDetail: current.statusDetail,
        amountCents: current.amountCents,
      };
      const types = [
        inserted ? PAGAMENTO_CRIADO : null,
        statusEvent(previous, gp.status),
      ].filter((t) => t !== null);
      const events: NewEvent[] = types.map((type) => ({
        type,
        version: 1,
        aggregateId: payment.id,
        payload,
      }));
      await deps.events.publish(manager, events);
      return { current, inserted, changed: inserted || previous !== gp.status };
    });
    // Depois do commit: a linha só sai se a mudança foi gravada
    if (inserted) {
      log.info(
        {
          orderId: order.id,
          method: current.method,
          providerPaymentId: current.providerPaymentId,
        },
        "cobrança criada",
      );
    }
    if (changed) {
      log.info(
        {
          orderId: order.id,
          status: current.status,
          // Base do SLO "aprovado → PAGO": tempo desde a criação da cobrança
          latencyMs: clock().getTime() - current.createdAt.getTime(),
        },
        "pagamento mudou de status",
      );
    }
    return current;
  };

  /** Pedido do próprio cliente, ainda dentro do prazo de pagamento. */
  async function payableOrder(user: CurrentUser, orderId: string) {
    authorize(user, "conta");
    const order = await orders.find(orderId);
    if (!order || order.customerId !== user.id) {
      throw new PaymentError("Pedido não encontrado.");
    }
    if (!PAYABLE.includes(order.status) || clock() >= order.expiresAt) {
      throw new PaymentError("Este pedido não aceita mais pagamento.");
    }
    return order;
  }

  const description = (order: OrderForPayment) =>
    `Pedido #${order.number} Paster Stick`;

  /** Comprador, entrega e itens do pedido, enviados junto com a cobrança. */
  const details = (
    order: OrderForPayment,
    deviceId: string | null,
  ): ChargeDetails => ({
    payer: {
      ...splitName(order.customerName),
      registeredAt: order.customerRegisteredAt,
      document: order.buyer?.document ?? null,
      phone: order.buyer?.phone ?? null,
    },
    address: order.address,
    items: order.items.map((item) => ({
      code: item.sku,
      title: item.productName,
      description: `Adesivo ${item.size} · ${item.material}`,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
    })),
    shipping: {
      label: `Frete ${order.shippingService}`,
      cents: order.shippingCents,
    },
    discountCents: order.discountCents,
    deviceId,
  });

  async function compensate(order: OrderForPayment) {
    const open = (await repository.listByOrder(await read(), order.id)).filter(
      (p) => p.status === "APROVADO" || p.status === "PENDENTE",
    );
    let refunded = 0;
    let canceled = 0;
    for (const payment of open) {
      if (payment.status === "APROVADO") {
        await record(await gateway.refund(payment), order);
        refunded += 1;
      } else {
        await record(await gateway.cancel(payment), order);
        canceled += 1;
      }
    }
    return { refunded, canceled };
  }

  return {
    /** Gera (ou reaproveita) o Pix do pedido, que expira junto com ele. */
    async payWithPix(
      user: CurrentUser,
      orderId: string,
      deviceId: string | null = null,
    ): Promise<Payment> {
      const order = await payableOrder(user, orderId);
      const manager = await read();
      const pending = (await repository.listByOrder(manager, orderId)).find(
        (p) =>
          p.method === "PIX" &&
          p.status === "PENDENTE" &&
          (p.expiresAt === null || p.expiresAt > clock()),
      );
      if (pending) return pending;
      const attempt =
        (await repository.countByOrder(manager, orderId, "PIX")) + 1;
      const gp = await gateway.createPix({
        idempotencyKey: `pix-${orderId}-${attempt}`,
        orderId,
        description: description(order),
        amountCents: order.totalCents,
        payerEmail: order.customerEmail,
        expiresAt: order.expiresAt,
        details: details(order, deviceId),
      });
      return record(gp, order);
    },

    /** Regra de parcelamento (vale para todos; a loja mostra o máximo). */
    async installmentSettings(): Promise<InstallmentSettings> {
      return deps.settings.get(await read());
    },

    /** Só ADMIN: muda a regra de parcelamento, com auditoria. */
    async updateInstallmentSettings(
      actor: CurrentUser,
      next: InstallmentSettings,
    ) {
      authorize(actor, ["ADMIN"]);
      assertInstallmentSettings(next);
      await write(async (manager) => {
        const before = await deps.settings.get(manager);
        await deps.settings.save(manager, next);
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "payment.parcelamento_alterado",
          entityType: "payment_settings",
          entityId: "1",
          before: { ...before },
          after: { ...next },
        });
      });
    },

    /** Cartão tokenizado no navegador (Card Payment Brick): só o token chega aqui. */
    async payWithCard(
      user: CurrentUser,
      orderId: string,
      card: CardData,
      deviceId: string | null = null,
    ): Promise<Payment> {
      const debit = isDebitCard(card.paymentMethodId, card.paymentTypeId);
      const order = await payableOrder(user, orderId);
      const manager = await read();
      const max = installmentsAllowed(
        await deps.settings.get(manager),
        order.totalCents,
        debit,
      );
      if (
        !Number.isInteger(card.installments) ||
        card.installments < 1 ||
        card.installments > max
      ) {
        throw new PaymentError(
          debit
            ? "Cartão de débito é só à vista."
            : max === 1
              ? "Este pedido é só à vista."
              : `Parcele em até ${max} vezes.`,
        );
      }
      // Contra teste de cartões roubados: a recusa também conta
      if (
        (await repository.countByOrder(manager, orderId, "CARTAO")) >=
        CARD_ATTEMPTS_PER_ORDER
      ) {
        throw new PaymentError(
          "Limite de tentativas com cartão neste pedido. Pague com Pix.",
        );
      }
      const hourAgo = new Date(clock().getTime() - 60 * 60_000);
      if (
        (await repository.countRecentByCustomer(
          manager,
          user.id,
          "CARTAO",
          hourAgo,
        )) >= CARD_ATTEMPTS_PER_HOUR
      ) {
        throw new PaymentError(
          "Muitas tentativas com cartão na última hora. Pague com Pix ou tente mais tarde.",
        );
      }
      const gp = await gateway.createCard({
        // O token é de uso único: a mesma submissão repetida não cobra duas vezes
        idempotencyKey: createHash("sha256")
          .update(`${orderId}:${card.token}`)
          .digest("hex"),
        orderId,
        description: description(order),
        amountCents: order.totalCents,
        card,
        details: details(order, deviceId),
      });
      return record(gp, order);
    },

    /**
     * Webhook: consulta o pagamento na API (fonte da verdade) e registra.
     * Cobrança de outro sistema na mesma conta (external_reference que não é
     * pedido nosso) é ignorada: reenviar não mudaria nada.
     */
    async sync(providerPaymentId: string): Promise<Payment | null> {
      const gp = await gateway.getPayment(providerPaymentId);
      const order = /^[0-9a-f-]{36}$/i.test(gp.orderId)
        ? await orders.find(gp.orderId)
        : null;
      if (!order) {
        log.warn(
          { providerPaymentId, orderId: gp.orderId },
          "Pagamento ignorado: pedido não existe",
        );
        return null;
      }
      return record(gp, order);
    },

    /**
     * Outra cobrança do pedido foi aprovada: cancela no gateway as pendentes
     * (ex.: o Pix gerado antes do cartão), para o cliente não pagar duas
     * vezes. Se uma delas foi paga nesse meio-tempo, o cancelamento devolve a
     * order paga e o pedido manda o segundo pagamento para a dead letter.
     */
    /**
     * Pagamento aprovado: cancela as outras cobranças pendentes do pedido
     * (o Pix gerado antes do cartão não é pago em dobro). Se o pedido já foi
     * cancelado (o Pix foi pago enquanto o cliente cancelava), compensa tudo,
     * inclusive reembolsando o pagamento que acabou de ser aprovado.
     */
    async cancelOtherPending(orderId: string, approvedPaymentId: string) {
      const order = await orders.find(orderId);
      if (!order) return 0;
      if (order.status === "CANCELADO") {
        return (await compensate(order)).canceled;
      }
      const pending = (
        await repository.listByOrder(await read(), orderId)
      ).filter((p) => p.status === "PENDENTE" && p.id !== approvedPaymentId);
      for (const payment of pending) {
        await record(await gateway.cancel(payment), order);
      }
      return pending.length;
    },

    /**
     * Pedido cancelado (saga de compensação): reembolsa no gateway os
     * pagamentos aprovados e cancela os pendentes (ex.: um Pix em aberto).
     * Idempotente: só age no que ainda está aprovado ou pendente, e o gateway
     * deduplica pela chave de idempotência de cada cobrança.
     */
    async compensateCanceledOrder(orderId: string) {
      const order = await orders.find(orderId);
      if (!order) throw new Error(`Pedido ${orderId} não existe`);
      return compensate(order);
    },

    /** Pagamentos de qualquer pedido, para a equipe (/adm). */
    async listForStaff(user: CurrentUser, orderId: string) {
      authorize(user, ["ADMIN", "OPERADOR_PRODUCAO"]);
      if (!/^[0-9a-f-]{36}$/i.test(orderId)) return [];
      return repository.listByOrder(await read(), orderId);
    },

    /** Pagamentos do pedido do próprio cliente (mais recente primeiro). */
    async listForOrder(user: CurrentUser, orderId: string) {
      authorize(user, "conta");
      const order = await orders.find(orderId);
      if (!order || order.customerId !== user.id) return [];
      return repository.listByOrder(await read(), orderId);
    },
  };
}
