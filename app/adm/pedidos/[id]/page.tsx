import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { describeVariant } from "@/modules/catalog";
import {
  CANCELLABLE,
  ORDER_STATUS_LABELS,
  formatAccessKey,
  formatOrderNumber,
  getOrderForAdmin,
} from "@/modules/ordering";
import {
  PAYMENT_STATUS_LABELS,
  listOrderPaymentsForStaff,
} from "@/modules/payment";
import { STAGE_LABELS, listOrderPrintJobs } from "@/modules/production";
import {
  SERVICE_LABELS,
  currentLabelMode,
  formatPostalCode,
  getOrderShipment,
  isService,
  trackingUrl,
  type LabelMode,
} from "@/modules/shipping";
import { formatBRL } from "@/shared/money";
import { ConfirmForm } from "../../../_components/confirm-form";
import { formatPhone, maskCpf } from "@/shared/documents";
import { PriceSummary } from "../../../_components/price-summary";
import { guardArea } from "../../../_lib/guard";
import {
  cancelOrderAction,
  markDeliveredAction,
  registerInvoiceAction,
} from "../../../_lib/order-admin-actions";
import {
  buyLabelAction,
  markShippedAction,
} from "../../../_lib/shipping-actions";

export const metadata: Metadata = { title: "Pedido | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const PAYMENT_LABELS = { PIX: "Pix", CARTAO: "Cartão" } as const;

/** Onde a etiqueta é comprada, dito na confirmação (gasta saldo?). */
const LABEL_MODE_TEXT: Record<LabelMode, string> = {
  simulado: "Etiqueta simulada: não usa o Melhor Envio nem gasta saldo.",
  sandbox: "Melhor Envio sandbox: usa o saldo fictício da conta de testes.",
  producao: "O valor é descontado do saldo da carteira do Melhor Envio.",
  bloqueado: "",
};

export default async function AdminOrderPage({
  params,
}: PageProps<"/adm/pedidos/[id]">) {
  const { id } = await params;
  const user = await guardArea("adm", `/adm/pedidos/${id}`);
  const order = await getOrderForAdmin(user, id);
  if (!order) notFound();
  const [printJobs, shipment, payments] = await Promise.all([
    listOrderPrintJobs(user, order.id),
    getOrderShipment(user, order.id),
    listOrderPaymentsForStaff(user, order.id),
  ]);
  // N10: cancelamento livre até o primeiro item sair da fila de impressão
  const printingStarted = printJobs.some(
    (job) => job.stage !== "NA_FILA" || job.failureCount > 0,
  );
  const cancellable = CANCELLABLE.includes(order.status) && !printingStarted;
  const paid = order.paymentId !== null;
  const labelMode = currentLabelMode();
  const labelReady = shipment?.status === "ETIQUETA_GERADA";
  // Só conta como compra começada se o Melhor Envio já tem o envio
  const labelStarted = Boolean(shipment?.providerShipmentId);
  const service = isService(order.shippingService)
    ? SERVICE_LABELS[order.shippingService]
    : order.shippingService;
  const isAdmin = user.roles.includes("ADMIN");
  const actor = (actorId: string | null) =>
    actorId === null
      ? "Sistema"
      : actorId === order.customerId
        ? "Cliente"
        : actorId === user.id
          ? "Você"
          : "Equipe";
  const { address } = order;
  const fields = { orderId: order.id, version: String(order.version) };

  return (
    <div className="stack">
      <p className="product-meta">
        <Link href="/adm/pedidos">← Pedidos</Link>
      </p>
      <h1>Pedido {formatOrderNumber(order.number)}</h1>
      <p>
        <span className={`status status-${order.status.toLowerCase()}`}>
          {ORDER_STATUS_LABELS[order.status]}
        </span>{" "}
        <span className="product-meta">
          feito em {dateTime.format(order.createdAt)} ·{" "}
          {PAYMENT_LABELS[order.paymentMethod]}
          {order.paidAt && `, pago em ${dateTime.format(order.paidAt)}`}
        </span>
      </p>
      <div className="cart-layout">
        <div className="stack">
          {order.status === "PAGO" && (
            <section className="card stack" aria-labelledby="next">
              <h2 id="next" className="h3">
                Próxima etapa: nota fiscal
              </h2>
              {isAdmin ? (
                <ConfirmForm
                  action={registerInvoiceAction}
                  fields={fields}
                  submitLabel="Registrar NF-e e faturar"
                  confirmTitle={`Faturar o pedido ${formatOrderNumber(order.number)}?`}
                  confirmText={
                    <p>
                      A nota fica registrada no pedido, o cliente recebe um
                      e-mail e os adesivos entram na fila de impressão. Essa
                      etapa não pode ser desfeita.
                    </p>
                  }
                >
                  <p className="field-hint">
                    Emita a NF-e no sistema da Sefaz e registre aqui o número e
                    a chave de acesso.
                  </p>
                  <div className="field">
                    <label htmlFor="invoiceNumber">Número da NF-e</label>
                    <input
                      id="invoiceNumber"
                      name="invoiceNumber"
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      maxLength={20}
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="invoiceKey">Chave de acesso</label>
                    <input
                      id="invoiceKey"
                      name="invoiceKey"
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      maxLength={60}
                      aria-describedby="invoiceKey-hint"
                    />
                    <p className="field-hint" id="invoiceKey-hint">
                      44 dígitos; espaços são ignorados.
                    </p>
                  </div>
                </ConfirmForm>
              ) : (
                <p>Aguardando a nota fiscal, registrada pelo administrador.</p>
              )}
            </section>
          )}
          {order.status === "PRONTO_PARA_ENVIO" && (
            <section className="card stack" aria-labelledby="next">
              <h2 id="next" className="h3">
                Próxima etapa: expedição
              </h2>
              {shipment?.status === "ENVIADA" ? (
                <p className="alert" role="status">
                  Postado com o rastreio {shipment.trackingCode}. O pedido passa
                  a Enviado em instantes; recarregue a página.
                </p>
              ) : labelReady ? (
                <p>
                  Etiqueta {service} comprada
                  {shipment.priceCents !== null &&
                    ` por ${formatBRL(shipment.priceCents)}`}
                  .{" "}
                  {shipment.labelUrl && (
                    <a
                      href={shipment.labelUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Imprimir etiqueta
                    </a>
                  )}
                </p>
              ) : isAdmin && labelMode === "bloqueado" ? (
                <p className="alert" role="status">
                  Compra de etiquetas desligada neste ambiente (Melhor Envio de
                  produção fora do deploy de produção). Use uma etiqueta
                  comprada fora e informe o rastreio.
                </p>
              ) : isAdmin ? (
                <ConfirmForm
                  action={buyLabelAction}
                  fields={{ orderId: order.id }}
                  submitLabel={
                    labelStarted
                      ? "Concluir compra da etiqueta"
                      : "Comprar etiqueta"
                  }
                  confirmTitle={`Comprar a etiqueta ${service} do pedido ${formatOrderNumber(order.number)}?`}
                  confirmText={
                    <>
                      <p>{LABEL_MODE_TEXT[labelMode]}</p>
                      <p>
                        Confira o endereço de entrega: depois de gerada, a
                        etiqueta só é cancelada antes da postagem.
                      </p>
                    </>
                  }
                >
                  {labelStarted && (
                    <p className="alert" role="status">
                      A compra anterior não terminou. Tentar de novo continua de
                      onde parou, sem pagar duas vezes.
                    </p>
                  )}
                  <div className="field">
                    <label htmlFor="recipientDocument">
                      CPF do destinatário
                    </label>
                    <input
                      id="recipientDocument"
                      name="recipientDocument"
                      inputMode="numeric"
                      autoComplete="off"
                      required
                      maxLength={14}
                      aria-describedby="recipientDocument-hint"
                    />
                    <p className="field-hint" id="recipientDocument-hint">
                      O mesmo da nota fiscal; os Correios exigem na etiqueta.
                    </p>
                  </div>
                  <div className="field">
                    <label htmlFor="recipientPhone">
                      Telefone do destinatário (opcional)
                    </label>
                    <input
                      id="recipientPhone"
                      name="recipientPhone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="off"
                      maxLength={20}
                    />
                  </div>
                </ConfirmForm>
              ) : (
                labelStarted && (
                  <p>
                    A compra da etiqueta não terminou; o administrador precisa
                    concluí-la.
                  </p>
                )
              )}
              {(!labelStarted || labelReady) && (
                <ConfirmForm
                  action={markShippedAction}
                  fields={{ orderId: order.id }}
                  submitLabel="Marcar como enviado"
                  confirmTitle={`O pedido ${formatOrderNumber(order.number)} foi postado?`}
                  confirmText={
                    <p>
                      O cliente recebe o código de rastreio por e-mail e o
                      pedido passa a Enviado. Essa etapa não pode ser desfeita.
                    </p>
                  }
                >
                  <div className="field">
                    <label htmlFor="trackingCode">Código de rastreio</label>
                    <input
                      id="trackingCode"
                      name="trackingCode"
                      autoComplete="off"
                      autoCapitalize="characters"
                      required={!labelReady}
                      maxLength={40}
                      placeholder="AB123456789BR"
                      aria-describedby="trackingCode-hint"
                    />
                    <p className="field-hint" id="trackingCode-hint">
                      {labelReady
                        ? "Deixe vazio para usar o rastreio informado pelo Melhor Envio."
                        : "Etiqueta comprada fora do sistema: digite o código impresso nela."}
                    </p>
                  </div>
                </ConfirmForm>
              )}
            </section>
          )}
          {order.status === "ENVIADO" && (
            <section className="card stack" aria-labelledby="next">
              <h2 id="next" className="h3">
                Próxima etapa: entrega
              </h2>
              <ConfirmForm
                action={markDeliveredAction}
                fields={fields}
                submitLabel="Confirmar entrega"
                confirmTitle={`O pedido ${formatOrderNumber(order.number)} foi entregue?`}
                confirmText={
                  <p>
                    Confira no rastreio que a entrega foi feita. O cliente
                    recebe um e-mail e o pedido é concluído.
                  </p>
                }
              />
            </section>
          )}
          <section className="card stack" aria-labelledby="status">
            <h2 id="status" className="h3">
              Acompanhamento
            </h2>
            <ol className="timeline">
              {order.timeline.map((step) => (
                <li
                  key={step.status}
                  className={
                    step.state === "pending" ? undefined : `is-${step.state}`
                  }
                  aria-current={step.state === "current" ? "step" : undefined}
                >
                  {step.label}
                  {step.at && (
                    <span className="product-meta">
                      {" "}
                      · {dateTime.format(step.at)}
                    </span>
                  )}
                </li>
              ))}
            </ol>
            <h3 className="h3">Histórico</h3>
            <ol className="history">
              {order.history.map((change, i) => (
                <li key={i}>
                  <strong>{ORDER_STATUS_LABELS[change.to]}</strong>
                  <br />
                  <span className="product-meta">
                    {dateTime.format(change.at)} · {actor(change.actorId)}
                    {change.reason && ` · ${change.reason}`}
                  </span>
                </li>
              ))}
            </ol>
          </section>
          {(order.status === "FATURADO" || order.status === "EM_PRODUCAO") && (
            <p className="alert" role="status">
              Os adesivos estão no{" "}
              <Link href="/adm/producao">quadro de produção</Link>. O pedido
              fica pronto para envio quando todos os itens forem conferidos.
            </p>
          )}
          {payments.length > 0 && (
            <section className="card stack" aria-labelledby="payments">
              <h2 id="payments" className="h3">
                Pagamentos
              </h2>
              <ul className="history">
                {payments.map((payment) => (
                  <li key={payment.id}>
                    <strong>
                      {PAYMENT_LABELS[payment.method]} ·{" "}
                      {formatBRL(payment.amountCents)}
                    </strong>{" "}
                    · {PAYMENT_STATUS_LABELS[payment.status]}
                    <br />
                    <span className="product-meta">
                      {dateTime.format(payment.createdAt)} · Mercado Pago{" "}
                      {payment.providerPaymentId}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {cancellable && (
            <section className="card stack" aria-labelledby="cancel">
              <h2 id="cancel" className="h3">
                Cancelar pedido
              </h2>
              <ConfirmForm
                action={cancelOrderAction}
                fields={fields}
                submitLabel="Cancelar pedido"
                confirmTitle={`Cancelar o pedido ${formatOrderNumber(order.number)}?`}
                confirmText={
                  <>
                    <p>
                      {paid
                        ? `O pagamento de ${formatBRL(order.totalCents)} é devolvido pelo Mercado Pago, pelo mesmo meio.`
                        : "Cobranças em aberto (Pix) são canceladas no Mercado Pago."}{" "}
                      O cliente recebe um e-mail com o motivo. Essa etapa não
                      pode ser desfeita.
                    </p>
                    {order.status === "FATURADO" && (
                      <p>
                        A NF-e já foi emitida: cancele-a também na Sefaz (até 24
                        h após a emissão) ou emita a nota de devolução.
                      </p>
                    )}
                  </>
                }
              >
                <div className="field">
                  <label htmlFor="reason">Motivo do cancelamento</label>
                  <textarea
                    id="reason"
                    name="reason"
                    required
                    minLength={3}
                    maxLength={300}
                    rows={2}
                    aria-describedby="reason-hint"
                  />
                  <p className="field-hint" id="reason-hint">
                    Vai no e-mail ao cliente e no histórico do pedido.
                  </p>
                </div>
              </ConfirmForm>
            </section>
          )}
          {printJobs.length > 0 && (
            <section className="card stack" aria-labelledby="print">
              <h2 id="print" className="h3">
                Impressão
              </h2>
              <ul className="history">
                {printJobs.map((job) => (
                  <li key={job.id}>
                    <strong>
                      {job.quantity} × {job.productName}
                    </strong>{" "}
                    ·{" "}
                    {job.canceledAt
                      ? "Cancelado (fora do quadro)"
                      : STAGE_LABELS[job.stage]}
                    {job.failureCount > 0 && (
                      <>
                        <br />
                        <span className="kanban-failure">
                          {job.failureCount === 1
                            ? "1 reimpressão"
                            : `${job.failureCount} reimpressões`}
                          {job.lastFailureReason &&
                            `: ${job.lastFailureReason}`}
                        </span>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {order.invoice && (
            <section className="card stack" aria-labelledby="invoice">
              <h2 id="invoice" className="h3">
                Nota fiscal
              </h2>
              <p>
                NF-e nº {order.invoice.number}, registrada em{" "}
                {dateTime.format(order.invoice.issuedAt)}
              </p>
              <p className="invoice-key">
                {formatAccessKey(order.invoice.key)}
              </p>
            </section>
          )}
          <section className="card stack" aria-labelledby="delivery">
            <h2 id="delivery" className="h3">
              Cliente e entrega
            </h2>
            <p>
              {order.customerName}
              <br />
              <a href={`mailto:${order.customerEmail}`}>
                {order.customerEmail}
              </a>
              {order.buyer && (
                <>
                  <br />
                  <a href={`tel:+55${order.buyer.phone}`}>
                    {formatPhone(order.buyer.phone)}
                  </a>
                  <br />
                  <span className="product-meta">
                    CPF {maskCpf(order.buyer.document)}
                  </span>
                </>
              )}
            </p>
            <address>
              {address.recipient}
              <br />
              {address.street}, {address.number}
              {address.complement ? ` – ${address.complement}` : ""}
              <br />
              {address.district} · {address.city}/{address.state}
              <br />
              CEP {formatPostalCode(address.postalCode)}
            </address>
            <p className="product-meta">
              {service} · até {order.shippingDays} dias úteis depois da postagem
            </p>
            {order.trackingCode && (
              <p>
                Rastreio{" "}
                <a
                  href={trackingUrl(order.trackingCode)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {order.trackingCode}
                </a>
              </p>
            )}
          </section>
        </div>
        <aside
          className="cart-summary card stack"
          aria-label="Resumo do pedido"
        >
          <h2 className="h3">Itens</h2>
          <ul className="checkout-items">
            {order.items.map((item) => (
              <li key={item.sku}>
                <span>
                  {item.quantity} × <strong>{item.productName}</strong>
                  <br />
                  <span className="product-meta">
                    {describeVariant(item)}
                    <br />
                    {item.sku}
                  </span>
                </span>
                <span>{formatBRL(item.unitPriceCents * item.quantity)}</span>
              </li>
            ))}
          </ul>
          <PriceSummary
            quantity={order.items.reduce((n, i) => n + i.quantity, 0)}
            subtotalCents={order.subtotalCents}
            discountCents={order.discountCents}
            shipping={
              order.shippingCents === 0
                ? "Grátis"
                : formatBRL(order.shippingCents)
            }
            totalCents={order.totalCents}
          />
          {order.couponCode && (
            <p className="product-meta">Cupom {order.couponCode} aplicado.</p>
          )}
        </aside>
      </div>
    </div>
  );
}
