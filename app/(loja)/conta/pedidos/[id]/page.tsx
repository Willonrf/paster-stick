import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { renderSVG } from "uqr";
import { describeVariant } from "@/modules/catalog";
import {
  CANCELLABLE,
  ORDER_STATUS_LABELS,
  formatOrderNumber,
  getCustomerOrder,
  isPayable,
} from "@/modules/ordering";
import {
  getInstallmentSettings,
  installmentsAllowed,
  listOrderPayments,
  paymentMode,
  rejectionMessage,
} from "@/modules/payment";
import {
  SERVICE_LABELS,
  formatPostalCode,
  isService,
  trackingUrl,
} from "@/modules/shipping";
import { formatBRL } from "@/shared/money";
import { ConfirmForm } from "../../../../_components/confirm-form";
import { DeviceIdField } from "../../../../_components/device-id";
import { InlineAction } from "../../../../_components/inline-action";
import { PriceSummary } from "../../../../_components/price-summary";
import {
  generatePixAction,
  simulatePixAction,
} from "../../../../_lib/payment-actions";
import { guardArea } from "../../../../_lib/guard";
import { cancelMyOrderAction } from "../../../../_lib/order-actions";
import {
  AutoRefresh,
  CardPayment,
  CopyCode,
  SimulatedCard,
} from "./payment-panel";

export const metadata: Metadata = {
  title: "Pedido | Paster Stick",
  robots: { index: false },
};

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const time = new Intl.DateTimeFormat("pt-BR", {
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function OrderPage({
  params,
  searchParams,
}: PageProps<"/conta/pedidos/[id]">) {
  const { id } = await params;
  const pixFailed = (await searchParams).pix === "erro";
  const user = await guardArea("conta", `/conta/pedidos/${id}`);
  const order = await getCustomerOrder(user, id);
  if (!order) notFound();
  const [payments, installments] = await Promise.all([
    listOrderPayments(user, id),
    getInstallmentSettings(),
  ]);
  const payable = isPayable(order, new Date());
  const approved = payments.find((p) => p.status === "APROVADO");
  const pix = payments.find(
    (p) => p.method === "PIX" && p.status === "PENDENTE",
  );
  const lastCard = payments.find((p) => p.method === "CARTAO");
  const lastPix = payments.find((p) => p.method === "PIX");
  // Pix recusado na criação (antifraude): avisa e deixa gerar de novo
  const pixRejection =
    lastPix?.status === "RECUSADO"
      ? rejectionMessage(lastPix.statusDetail)
      : null;
  const rejection =
    lastCard?.status === "RECUSADO" || lastCard?.status === "CANCELADO"
      ? rejectionMessage(lastCard.statusDetail)
      : null;
  const simulated = paymentMode() === "simulado";
  const confirming = !!approved && order.status !== "PAGO" && payable;
  const { address } = order;
  const refunds = payments.filter(
    (p) => p.status === "REEMBOLSADO" || p.status === "ESTORNADO",
  );
  // O caso de uso ainda confere a impressão (FATURADO pode já estar na impressora)
  const cancellable = CANCELLABLE.includes(order.status);

  return (
    <div className="stack">
      <p className="product-meta">
        <Link href="/conta/pedidos">← Meus pedidos</Link>
      </p>
      <h1>Pedido {formatOrderNumber(order.number)}</h1>
      <p>
        <span className="badge">{ORDER_STATUS_LABELS[order.status]}</span>{" "}
        <span className="product-meta">
          feito em {dateTime.format(order.createdAt)}
        </span>
      </p>
      {(payable || confirming) && <AutoRefresh />}
      <div className="cart-layout">
        <div className="stack">
          {confirming && (
            <p className="alert" role="status">
              Pagamento aprovado! Confirmando o pedido…
            </p>
          )}
          {payable && !approved && (
            <section className="card stack" aria-labelledby="pay">
              <h2 id="pay" className="h3">
                Pagamento
              </h2>
              <p>
                Pague até <strong>{time.format(order.expiresAt)}</strong>;
                depois disso o pedido expira.
              </p>
              {pix ? (
                <div className="pix-panel stack">
                  <h3 className="h3">Pix</h3>
                  {/* eslint-disable-next-line @next/next/no-img-element -- SVG gerado no servidor, sem otimização */}
                  <img
                    className="pix-qr"
                    src={`data:image/svg+xml;utf8,${encodeURIComponent(
                      renderSVG(pix.pixCode ?? "", {
                        blackColor: "#1E1B2E",
                        border: 2,
                      }),
                    )}`}
                    width={220}
                    height={220}
                    alt="QR Code do Pix"
                  />
                  <p className="product-meta">
                    Abra o app do banco, escolha Pix e leia o QR Code, ou use o
                    código copia e cola:
                  </p>
                  <CopyCode code={pix.pixCode ?? ""} />
                  {simulated && (
                    <InlineAction
                      action={simulatePixAction}
                      fields={{ orderId: order.id }}
                      label="Simular Pix pago (ambiente de teste)"
                    />
                  )}
                </div>
              ) : (
                <>
                  {pixFailed ? (
                    <p className="field-error" role="alert">
                      Não conseguimos gerar o Pix agora. Seu pedido está
                      guardado: tente de novo no botão abaixo.
                    </p>
                  ) : (
                    pixRejection && (
                      <p className="field-error" role="alert">
                        {pixRejection}
                      </p>
                    )
                  )}
                  <InlineAction
                    action={generatePixAction}
                    fields={{ orderId: order.id }}
                    label={
                      pixFailed ? "Tentar gerar o Pix de novo" : "Pagar com Pix"
                    }
                  >
                    <DeviceIdField enabled={!simulated} />
                  </InlineAction>
                </>
              )}
              <hr className="divider" />
              <h3 className="h3">Cartão de crédito ou débito</h3>
              {rejection && (
                <p className="field-error" role="alert">
                  {rejection}
                </p>
              )}
              {lastCard?.status === "PENDENTE" ? (
                <p className="alert" role="status">
                  Pagamento com cartão em análise. Avisaremos por e-mail.
                </p>
              ) : simulated ? (
                <SimulatedCard
                  orderId={order.id}
                  email={user.email}
                  shownError={rejection}
                />
              ) : (
                <CardPayment
                  shownError={rejection}
                  orderId={order.id}
                  amountCents={order.totalCents}
                  email={user.email}
                  publicKey={process.env.NEXT_PUBLIC_MP_PUBLIC_KEY ?? ""}
                  maxInstallments={installmentsAllowed(
                    installments,
                    order.totalCents,
                  )}
                />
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
            {order.history.at(-1)?.reason && (
              <p className="product-meta">{order.history.at(-1)!.reason}</p>
            )}
          </section>
          {order.status === "CANCELADO" && (approved || refunds.length > 0) && (
            <p className="alert" role="status">
              {refunds.length > 0
                ? `Reembolso de ${formatBRL(refunds[0].amountCents)} feito pelo mesmo meio de pagamento. No Pix o valor volta na hora; no cartão, aparece em até duas faturas.`
                : "Reembolso em andamento pelo mesmo meio de pagamento. Avisamos por e-mail."}
            </p>
          )}
          <section className="card stack" aria-labelledby="delivery">
            <h2 id="delivery" className="h3">
              Entrega
            </h2>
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
            {order.trackingCode && (
              <p>
                Código de rastreio:{" "}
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
                  <span className="product-meta">{describeVariant(item)}</span>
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
          {cancellable && (
            <ConfirmForm
              action={cancelMyOrderAction}
              fields={{ orderId: order.id, version: String(order.version) }}
              submitLabel="Cancelar pedido"
              confirmTitle={`Cancelar o pedido ${formatOrderNumber(order.number)}?`}
              confirmText={
                <p>
                  {order.paymentId
                    ? `Devolvemos ${formatBRL(order.totalCents)} pelo mesmo meio de pagamento.`
                    : "O pedido é encerrado e o Pix em aberto deixa de valer."}{" "}
                  Depois de cancelado, não é possível reativar.
                </p>
              }
            />
          )}
          <p>
            <Link
              href={`/ajuda/contato?assunto=${order.status === "ENTREGUE" ? "ARREPENDIMENTO" : "PEDIDO"}&pedido=${order.id}`}
            >
              Precisa de ajuda com este pedido?
            </Link>
          </p>
        </aside>
      </div>
    </div>
  );
}
