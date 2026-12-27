import { authorize, type CurrentUser } from "@/modules/identity";
import { isValidCpf, normalizePhone } from "@/shared/documents";
import { OrderConflictError, OrderError } from "../domain/errors";
import {
  assertNewOrder,
  paymentDeadline,
  EXPIRATION_GRACE_MINUTES,
  type NewOrder,
  type Order,
  type BuyerContact,
  type PaymentMethod,
  type ShippingAddress,
} from "../domain/order";
import { AWAITING_PAYMENT, orderTimeline } from "../domain/status";
import { PEDIDO_CRIADO, type PedidoCriadoV1 } from "../events";
import type { ArtistsPort, CartOwner, CartPort, OrderingDeps } from "./ports";
import { changeStatus } from "./transitions";
import { loggerFor } from "@/shared/log";

const log = loggerFor("ordering");

export interface PlaceOrderInput {
  customer: CurrentUser;
  cartId: string | null;
  address: ShippingAddress;
  /** CPF e telefone de quem compra (em qualquer formato; conferidos aqui). */
  buyer: BuyerContact;
  paymentMethod: PaymentMethod;
  /** Total que o cliente viu no resumo: se mudou, ele confere antes de comprar. */
  expectedTotalCents: number;
  /**
   * Chave única do formulário (UUID gerado ao abrir o checkout). O mesmo envio
   * repetido (duplo clique, duas abas, reenvio do navegador) devolve o pedido
   * já criado em vez de criar outro.
   */
  checkoutKey: string;
}

/** CPF com os dígitos verificadores e telefone com DDD, só os dígitos. */
function buyerContact(input: BuyerContact): BuyerContact {
  const document = input.document.replace(/\D/g, "");
  if (!isValidCpf(document)) {
    throw new OrderError("CPF inválido. Confira os números.");
  }
  const phone = normalizePhone(input.phone);
  if (!phone) {
    throw new OrderError("Telefone inválido. Informe o DDD e o número.");
  }
  return { document, phone };
}

export function makeOrdering(
  deps: OrderingDeps & { cart: CartPort; artists: ArtistsPort },
) {
  const { repository, cart, write, read } = deps;
  const clock = deps.now ?? (() => new Date());

  /** Pedido do próprio cliente; o de outro (IDOR) é tratado como inexistente. */
  async function ownOrder(user: CurrentUser, id: string) {
    authorize(user, "conta");
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const manager = await read();
    const order = await repository.find(manager, id);
    return order && order.customerId === user.id ? { manager, order } : null;
  }

  /** Monta o pedido a partir do carrinho e grava (sem a checagem da chave). */
  async function create(
    customer: CurrentUser,
    input: PlaceOrderInput,
  ): Promise<Order> {
    const owner: CartOwner = {
      cartId: input.cartId,
      customerId: customer.id,
    };
    const buyer = buyerContact(input.buyer);
    const view = await cart.view(owner);
    if (view.items.length === 0) {
      throw new OrderError("Seu carrinho está vazio.");
    }
    if (view.unavailable.length > 0) {
      throw new OrderError(
        "Alguns adesivos do carrinho saíram da loja. Remova-os para continuar.",
      );
    }
    const shipping = view.shipping;
    if (!shipping || !("selected" in shipping)) {
      throw new OrderError("Calcule o frete com o CEP de entrega.");
    }
    if (shipping.postalCode !== input.address.postalCode) {
      throw new OrderError(
        "O CEP do endereço é diferente do CEP do frete. Calcule o frete de novo.",
      );
    }
    const { price } = view.pricing;
    if (price.totalCents !== input.expectedTotalCents) {
      throw new OrderError(
        "O total do pedido mudou. Confira o resumo atualizado e confirme de novo.",
      );
    }
    const artists = await deps.artists.ofProducts([
      ...new Set(view.items.map((item) => item.productId)),
    ]);
    const now = clock();
    const draft: NewOrder = assertNewOrder({
      customerId: customer.id,
      customerEmail: customer.email,
      customerName: customer.name,
      items: view.items.map((item, i) => {
        const discountCents = price.lineDiscountsCents[i] ?? 0;
        return {
          sku: item.sku,
          productId: item.productId,
          productName: item.name,
          format: item.format,
          size: item.size,
          material: item.material,
          unitPriceCents: item.priceCents,
          quantity: item.quantity,
          discountCents,
          totalCents: item.priceCents * item.quantity - discountCents,
          // Comissão do artista no momento da venda (N2)
          artistId: artists.get(item.productId)?.artistId ?? null,
          commissionBps: artists.get(item.productId)?.commissionBps ?? null,
        };
      }),
      subtotalCents: price.subtotalCents,
      discountCents: price.discountCents,
      shippingCents: price.shippingCents,
      totalCents: price.totalCents,
      couponCode: price.couponDiscount?.code ?? null,
      shippingService: shipping.selected.service,
      shippingDays: shipping.selected.deliveryDays,
      address: input.address,
      buyer,
      paymentMethod: input.paymentMethod,
      expiresAt: paymentDeadline(now),
    });
    const order = await write(async (manager) => {
      const created = await repository.insert(
        manager,
        draft,
        input.checkoutKey,
      );
      if (!created) return null; // o envio concorrente gravou antes
      await repository.appendHistory(manager, created.id, {
        from: null,
        to: "CRIADO",
        actorId: customer.id,
        reason: null,
        at: created.createdAt,
      });
      const payload: PedidoCriadoV1 = {
        orderId: created.id,
        number: created.number,
        customerId: created.customerId,
        totalCents: created.totalCents,
        paymentMethod: created.paymentMethod,
      };
      await deps.events.publish(manager, [
        { type: PEDIDO_CRIADO, version: 1, aggregateId: created.id, payload },
      ]);
      return created;
    });
    // null: o envio concorrente gravou antes (o catch em place devolve o dele)
    if (!order) throw new OrderError("Pedido já criado por outro envio.");
    log.info(
      {
        orderId: order.id,
        number: order.number,
        totalCents: order.totalCents,
        items: order.items.reduce((sum, item) => sum + item.quantity, 0),
      },
      "pedido criado",
    );
    await cart.clear(owner);
    return order;
  }

  return {
    /**
     * Checkout: recalcula tudo a partir do carrinho no servidor, grava o pedido
     * CRIADO com snapshots e publica `pedido.criado`; depois esvazia o carrinho.
     * Idempotente pela `checkoutKey`.
     */
    async place(input: PlaceOrderInput): Promise<Order> {
      const customer = authorize(input.customer, "conta");
      if (!/^[0-9a-f-]{36}$/i.test(input.checkoutKey)) {
        throw new OrderError("Recarregue a página e confirme de novo.");
      }
      const byKey = async () =>
        repository.findByCheckoutKey(
          await read(),
          customer.id,
          input.checkoutKey,
        );
      const previous = await byKey();
      if (previous) return previous; // reenvio de um pedido já criado
      try {
        return await create(customer, input);
      } catch (error) {
        // O envio concorrente com a mesma chave pode ter criado o pedido (e
        // esvaziado o carrinho) enquanto este lia: vale o pedido dele
        const winner = await byKey();
        if (winner) return winner;
        throw error;
      }
    },

    /** CPF e telefone do último pedido, para não pedir de novo. */
    async lastBuyer(user: CurrentUser) {
      authorize(user, "conta");
      return repository.lastBuyer(await read(), user.id);
    },

    async listForCustomer(user: CurrentUser) {
      authorize(user, "conta");
      return repository.listByCustomer(await read(), user.id);
    },

    /** Pedido com linha do tempo; null se não existe ou é de outro cliente. */
    async getForCustomer(user: CurrentUser, id: string) {
      const found = await ownOrder(user, id);
      if (!found) return null;
      const history = await repository.history(found.manager, id);
      return {
        ...found.order,
        history,
        timeline: orderTimeline(found.order.status, history),
      };
    },

    /** Leitura para o módulo payment: valor e dono vêm sempre do pedido. */
    async forPayment(id: string) {
      if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
      return repository.find(await read(), id);
    },

    /** Job agendado: expira pedidos não pagos depois do prazo (+ folga). */
    async expireOverdue(): Promise<number> {
      const now = clock();
      const before = new Date(
        now.getTime() - EXPIRATION_GRACE_MINUTES * 60_000,
      );
      const ids = await repository.findExpired(await read(), before);
      let expired = 0;
      for (const id of ids) {
        try {
          await write(async (manager) => {
            const order = await repository.find(manager, id);
            if (!order || !AWAITING_PAYMENT.includes(order.status)) return;
            await changeStatus(deps, manager, order, "EXPIRADO", {
              actorId: null,
              reason: "Pagamento não confirmado no prazo.",
              at: now,
            });
            expired += 1;
          });
        } catch (error) {
          // Pago enquanto expirava: o pagamento venceu a corrida
          if (!(error instanceof OrderConflictError)) throw error;
        }
      }
      return expired;
    },

    topProductIds: async (since: Date, limit: number) =>
      repository.topProductIds(await read(), since, limit),
  };
}
