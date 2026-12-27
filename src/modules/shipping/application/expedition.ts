import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import type { EventBus } from "@/shared/events";
import { digits, isValidCpf } from "@/shared/documents";
import { ShippingError } from "../domain/errors";
import { parcelFor } from "../domain/parcel";
import { parseSender, type Sender } from "../domain/sender";
import { parseTrackingCode, trackingUrl } from "../domain/shipment";
import { PEDIDO_ENVIADO, type PedidoEnviadoV1 } from "../events";
import type {
  LabelRequest,
  OrdersPort,
  RecordAuditLog,
  SenderRepository,
  ShipmentRepository,
  ShippingLabeler,
  ShippingOrder,
  ShippingSettingsRepository,
} from "./ports";
import { loggerFor } from "@/shared/log";

const log = loggerFor("shipping");

const STAFF = ["ADMIN", "OPERADOR_PRODUCAO"] as const;
/** Tempo máximo de uma compra de etiqueta (trava contra compra em dobro). */
const CLAIM_MINUTES = 2;

const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export interface ExpeditionDeps {
  orders: OrdersPort;
  labeler: ShippingLabeler;
  shipments: ShipmentRepository;
  senders: SenderRepository;
  settings: ShippingSettingsRepository;
  events: EventBus;
  recordAuditLog: RecordAuditLog;
  /** Onde a compra acontece (simulado, sandbox, produção), para o log. */
  labelMode?: () => string;
  read: () => Promise<EntityManager>;
  write: <T>(run: (manager: EntityManager) => Promise<T>) => Promise<T>;
  now?: () => Date;
}

export function makeExpedition(deps: ExpeditionDeps) {
  const { orders, labeler, shipments, read, write } = deps;
  const clock = deps.now ?? (() => new Date());

  async function readyOrder(orderId: string): Promise<ShippingOrder> {
    const order = isUuid(orderId) ? await orders.find(orderId) : null;
    if (!order) throw new ShippingError("Pedido não encontrado.");
    if (order.status !== "PRONTO_PARA_ENVIO") {
      throw new ShippingError(
        "Só pedidos prontos para envio (produção concluída) são despachados.",
      );
    }
    return order;
  }

  function labelRequest(
    order: ShippingOrder,
    sender: Sender,
    originPostalCode: string,
    recipient: { document: string; phone: string | null },
  ): LabelRequest {
    if (!order.invoice) {
      throw new ShippingError("O pedido não tem nota fiscal registrada.");
    }
    const quantity = order.items.reduce((n, i) => n + i.quantity, 0);
    const itemsCents = order.items.reduce((n, i) => n + i.totalCents, 0);
    const { address } = order;
    return {
      service: order.shippingService,
      from: {
        name: sender.name,
        document: sender.companyDocument,
        kind: "empresa",
        stateRegister: sender.stateRegister,
        phone: sender.phone,
        email: sender.email,
        postalCode: originPostalCode,
        street: sender.street,
        number: sender.number,
        complement: sender.complement,
        district: sender.district,
        city: sender.city,
        state: sender.state,
      },
      to: {
        name: address.recipient,
        document: recipient.document,
        kind: "pessoa",
        stateRegister: null,
        phone: recipient.phone,
        email: order.customerEmail,
        postalCode: address.postalCode,
        street: address.street,
        number: address.number,
        complement: address.complement,
        district: address.district,
        city: address.city,
        state: address.state,
      },
      // Valor líquido por unidade (com o desconto rateado), como na nota
      products: order.items.map((i) => ({
        name: i.productName,
        quantity: i.quantity,
        unitCents: Math.round(i.totalCents / i.quantity),
      })),
      parcel: parcelFor(quantity),
      insuranceCents: itemsCents,
      invoiceKey: order.invoice.key,
      reminder: `Pedido #${order.number}`,
    };
  }

  return {
    /** Envio do pedido (etiqueta, rastreio), para a equipe. */
    async forOrder(actor: CurrentUser, orderId: string) {
      authorize(actor, STAFF);
      if (!isUuid(orderId)) return null;
      return shipments.findByOrder(await read(), orderId);
    },

    sender: async () => deps.senders.get(await read()),

    async updateSender(actor: CurrentUser, input: Sender) {
      authorize(actor, ["ADMIN"]);
      const sender = parseSender(input);
      await write(async (manager) => {
        const before = await deps.senders.get(manager);
        await deps.senders.save(manager, sender);
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "shipping.remetente_alterado",
          entityType: "shipping_settings",
          entityId: "1",
          before: before ? { ...before } : null,
          after: { ...sender },
        });
      });
    },

    /**
     * Compra a etiqueta (gasta saldo da carteira do Melhor Envio). Cada passo
     * (carrinho, pagamento, geração, impressão) é gravado assim que acontece;
     * uma nova tentativa consulta a transportadora e continua de onde parou,
     * sem pagar duas vezes. A trava impede duas compras simultâneas.
     */
    async buyLabel(
      actor: CurrentUser,
      input: {
        orderId: string;
        recipientDocument: string;
        recipientPhone: string;
      },
    ) {
      authorize(actor, ["ADMIN"]);
      const order = await readyOrder(input.orderId);
      const document = digits(input.recipientDocument);
      if (!isValidCpf(document)) {
        throw new ShippingError(
          "CPF do destinatário inválido (o mesmo da nota).",
        );
      }
      const phone = digits(input.recipientPhone);
      if (phone && (phone.length < 10 || phone.length > 11)) {
        throw new ShippingError("Telefone do destinatário com DDD.");
      }
      const manager = await read();
      const [sender, settings] = await Promise.all([
        deps.senders.get(manager),
        deps.settings.get(manager),
      ]);
      if (!sender || !settings.originPostalCode) {
        throw new ShippingError(
          "Configure o remetente e o CEP de origem em Frete antes de comprar etiquetas.",
        );
      }
      const request = labelRequest(order, sender, settings.originPostalCode, {
        document,
        phone: phone || null,
      });

      const existing = await shipments.findByOrder(manager, order.id);
      if (existing?.provider === "manual") {
        throw new ShippingError(
          "Este pedido já foi enviado com etiqueta própria.",
        );
      }
      if (
        existing?.status === "ETIQUETA_GERADA" ||
        existing?.status === "ENVIADA"
      ) {
        return existing; // já comprada: nada a fazer
      }
      await write((m) =>
        shipments.ensure(m, {
          orderId: order.id,
          orderNumber: order.number,
          provider: labeler.provider,
          service: order.shippingService,
        }),
      );
      const until = new Date(clock().getTime() + CLAIM_MINUTES * 60_000);
      if (!(await write((m) => shipments.claim(m, order.id, until)))) {
        throw new ShippingError(
          "Outra pessoa está comprando a etiqueta deste pedido. Aguarde e recarregue.",
        );
      }
      const save = (patch: Parameters<ShipmentRepository["update"]>[2]) =>
        write((m) => shipments.update(m, order.id, patch));
      try {
        let current = (await shipments.findByOrder(await read(), order.id))!;
        if (current.status === "ETIQUETA_GERADA") return current;
        // Passo de onde esta tentativa partiu (retomada mostra o anterior)
        const step = current.providerShipmentId
          ? current.status.toLowerCase()
          : "inicio";
        let id = current.providerShipmentId;
        if (!id) {
          const cart = await labeler.addToCart(request);
          id = cart.providerShipmentId;
          await save({
            provider: labeler.provider,
            providerShipmentId: id,
            priceCents: cart.priceCents,
            status: "NO_CARRINHO",
          });
        }
        // A transportadora é a fonte da verdade: retoma do passo em que parou
        let remote = (await labeler.status(id)).status;
        if (remote === "cancelada") {
          // Carrinho vencido (7 dias) ou etiqueta cancelada: começa de novo
          await save({ providerShipmentId: null, status: "NO_CARRINHO" });
          throw new ShippingError(
            "A etiqueta anterior foi cancelada no Melhor Envio. Tente comprar de novo.",
          );
        }
        if (remote === "no_carrinho") {
          await labeler.checkout(id);
          await save({ status: "PAGA" });
          remote = "paga";
        }
        if (remote === "paga") {
          await labeler.generate(id);
        }
        const labelUrl = await labeler.print(id);
        await write(async (m) => {
          await shipments.update(m, order.id, {
            status: "ETIQUETA_GERADA",
            labelUrl,
          });
          current = (await shipments.findByOrder(m, order.id))!;
          await deps.recordAuditLog(m, {
            actorId: actor.id,
            action: "shipping.etiqueta_comprada",
            entityType: "order",
            entityId: order.id,
            after: {
              provider: labeler.provider,
              providerShipmentId: id,
              priceCents: current.priceCents,
            },
          });
        });
        log.info(
          { orderId: order.id, step, mode: deps.labelMode?.() ?? null },
          "etiqueta comprada",
        );
        return current;
      } finally {
        await write((m) => shipments.release(m, order.id));
      }
    },

    /**
     * Pacote postado: grava o rastreio e publica `pedido.enviado` (o pedido
     * vira ENVIADO e o cliente recebe o código). Com etiqueta do sistema, o
     * código vem da transportadora se não for digitado; sem ela, é obrigatório.
     */
    async markShipped(
      actor: CurrentUser,
      input: { orderId: string; trackingCode: string },
    ) {
      authorize(actor, STAFF);
      const order = await readyOrder(input.orderId);
      const existing = await shipments.findByOrder(await read(), order.id);
      if (existing?.status === "ENVIADA") {
        throw new ShippingError("Este pedido já foi marcado como enviado.");
      }
      // Compra recusada antes do carrinho não deixa nada no Melhor Envio:
      // a equipe pode seguir com uma etiqueta comprada fora
      const started = Boolean(existing?.providerShipmentId);
      if (started && existing!.status !== "ETIQUETA_GERADA") {
        throw new ShippingError(
          "A compra da etiqueta não terminou. Conclua a compra antes de enviar.",
        );
      }
      let raw = input.trackingCode.trim();
      if (!raw && started) {
        raw =
          (await labeler.status(existing!.providerShipmentId!)).trackingCode ??
          "";
        if (!raw) {
          throw new ShippingError(
            "O Melhor Envio ainda não informou o rastreio. Digite o código da etiqueta.",
          );
        }
      }
      if (!raw) {
        throw new ShippingError("Informe o código de rastreio da etiqueta.");
      }
      const trackingCode = parseTrackingCode(raw);
      const at = clock();
      await write(async (manager) => {
        if (!existing) {
          await shipments.ensure(manager, {
            orderId: order.id,
            orderNumber: order.number,
            provider: "manual",
            service: order.shippingService,
          });
        }
        if (
          !(await shipments.ship(manager, order.id, {
            trackingCode,
            shippedAt: at,
          }))
        ) {
          throw new ShippingError(
            "O envio mudou enquanto você confirmava (já enviado ou etiqueta sendo comprada). Recarregue a página.",
          );
        }
        const payload: PedidoEnviadoV1 = {
          orderId: order.id,
          orderNumber: order.number,
          customerId: order.customerId,
          email: order.customerEmail,
          name: order.customerName,
          service: order.shippingService,
          trackingCode,
          trackingUrl: trackingUrl(trackingCode),
          actorId: actor.id,
        };
        await deps.events.publish(manager, [
          { type: PEDIDO_ENVIADO, version: 1, aggregateId: order.id, payload },
        ]);
        await deps.recordAuditLog(manager, {
          actorId: actor.id,
          action: "shipping.pedido_enviado",
          entityType: "order",
          entityId: order.id,
          after: {
            trackingCode,
            provider: started ? existing!.provider : "manual",
          },
        });
      });
      return trackingCode;
    },
  };
}
