import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  MATERIAL_LABELS,
  SIZE_LABELS,
  isMaterial,
  isSize,
} from "@/modules/catalog";
import {
  ORDER_STATUS_LABELS,
  formatAccessKey,
  formatOrderNumber,
  getOrderForAdmin,
} from "@/modules/ordering";
import { STAGE_LABELS, listOrderPrintJobs } from "@/modules/production";
import {
  SERVICE_LABELS,
  formatPostalCode,
  isService,
} from "@/modules/shipping";
import { formatBRL } from "@/shared/money";
import { ConfirmForm } from "../../../_components/confirm-form";
import { PriceSummary } from "../../../_components/price-summary";
import { guardArea } from "../../../_lib/guard";
import { registerInvoiceAction } from "../../../_lib/order-admin-actions";

export const metadata: Metadata = { title: "Pedido | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const PAYMENT_LABELS = { PIX: "Pix", CARTAO: "Cartão" } as const;

export default async function AdminOrderPage({
  params,
}: PageProps<"/adm/pedidos/[id]">) {
  const { id } = await params;
  const user = await guardArea("adm", `/adm/pedidos/${id}`);
  const order = await getOrderForAdmin(user, id);
  if (!order) notFound();
  const printJobs = await listOrderPrintJobs(user, order.id);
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
                    · {STAGE_LABELS[job.stage]}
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
              {isService(order.shippingService)
                ? SERVICE_LABELS[order.shippingService]
                : order.shippingService}{" "}
              · até {order.shippingDays} dias úteis depois da postagem
            </p>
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
                    {isSize(item.size) ? SIZE_LABELS[item.size] : item.size} ·{" "}
                    {isMaterial(item.material)
                      ? MATERIAL_LABELS[item.material]
                      : item.material}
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
