import { randomUUID } from "node:crypto";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { getCart } from "@/modules/cart";
import {
  formatLeadTime,
  getCatalogSettings,
  describeVariant,
} from "@/modules/catalog";
import { getCurrentUser } from "@/modules/identity";
import {
  MAX_SAVED_ADDRESSES,
  formatAddressLine,
  getLastBuyerContact,
  listSavedAddresses,
} from "@/modules/ordering";
import {
  getInstallmentSettings,
  installmentsLabel,
  paymentMode,
} from "@/modules/payment";
import { formatPostalCode } from "@/modules/shipping";
import { formatCpf, formatPhone } from "@/shared/documents";
import { formatBRL } from "@/shared/money";
import { ActionForm } from "../../_components/action-form";
import { PriceSummary } from "../../_components/price-summary";
import { signUpAction } from "../../_lib/auth-actions";
import { cartOwner, lastPostalCode } from "../../_lib/cart";
import { countPageView } from "../../_lib/funnel";
import { CheckoutForm } from "./checkout-form";

export const metadata: Metadata = {
  title: "Finalizar compra | Paster Stick",
  robots: { index: false },
};

const NEXT = "/checkout";

/** Checkout em uma página: conta (criada aqui mesmo), entrega e pagamento. */
export default async function CheckoutPage() {
  const user = await getCurrentUser(await headers());
  const [cart, settings, savedPostalCode, lastBuyer, installments, saved] =
    await Promise.all([
      cartOwner(user).then((owner) => getCart(owner)),
      getCatalogSettings(),
      lastPostalCode(),
      user ? getLastBuyerContact(user) : null,
      getInstallmentSettings(),
      user ? listSavedAddresses(user) : [],
    ]);
  if (cart.items.length === 0) {
    return (
      <section className="stack narrow">
        <h1>Finalizar compra</h1>
        <p>Seu carrinho está vazio.</p>
        <p>
          <Link href="/adesivos" className="btn btn-outline">
            Ver adesivos
          </Link>
        </p>
      </section>
    );
  }
  // Só com itens: o carrinho vazio não é uma etapa do funil
  await countPageView("checkout_aberto");
  const { price, coupon } = cart.pricing;
  const shipping = cart.shipping;
  const selected =
    shipping && "selected" in shipping ? shipping.selected : null;
  return (
    <>
      <h1>Finalizar compra</h1>
      <div className="cart-layout">
        <div className="stack">
          <section className="card stack" aria-labelledby="checkout-account">
            <h2 id="checkout-account" className="h3">
              1. Sua conta
            </h2>
            {user ? (
              <p>
                Comprando como <strong>{user.name}</strong> ({user.email}).
              </p>
            ) : (
              <>
                <p className="field-hint">
                  Crie sua conta aqui mesmo para acompanhar o pedido. Já tem
                  conta?{" "}
                  <Link href={`/entrar?proximo=${encodeURIComponent(NEXT)}`}>
                    Entrar
                  </Link>
                </p>
                <ActionForm
                  action={signUpAction}
                  submitLabel="Criar conta e continuar"
                >
                  <input type="hidden" name="proximo" value={NEXT} />
                  <div className="field">
                    <label htmlFor="name">Nome</label>
                    <input id="name" name="name" autoComplete="name" required />
                  </div>
                  <div className="field">
                    <label htmlFor="email">E-mail</label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      autoComplete="email"
                      required
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="password">Senha</label>
                    <input
                      id="password"
                      name="password"
                      type="password"
                      autoComplete="new-password"
                      minLength={10}
                      aria-describedby="password-hint"
                      required
                    />
                    <p id="password-hint" className="field-hint">
                      Mínimo de 10 caracteres.
                    </p>
                  </div>
                </ActionForm>
              </>
            )}
          </section>
          <section className="card stack" aria-labelledby="checkout-delivery">
            <h2 id="checkout-delivery" className="h3">
              2. Entrega e pagamento
            </h2>
            {user ? (
              <CheckoutForm
                checkoutKey={randomUUID()}
                antifraud={paymentMode() === "mercado_pago"}
                recipient={user.name}
                installments={installmentsLabel(installments)}
                buyer={
                  lastBuyer && {
                    document: formatCpf(lastBuyer.document),
                    phone: formatPhone(lastBuyer.phone),
                  }
                }
                postalCode={
                  shipping?.postalCode
                    ? formatPostalCode(shipping.postalCode)
                    : savedPostalCode && formatPostalCode(savedPostalCode)
                }
                shippingPostalCode={selected ? shipping!.postalCode : null}
                shipping={
                  shipping && "options" in shipping
                    ? {
                        options: shipping.options,
                        selected: shipping.selected.service,
                      }
                    : null
                }
                shippingError={
                  shipping && "error" in shipping ? shipping.error : null
                }
                totalCents={price.totalCents}
                savedAddresses={saved.map((entry) => ({
                  ...entry,
                  line: formatAddressLine(entry.address),
                }))}
                canSaveAddress={saved.length < MAX_SAVED_ADDRESSES}
              />
            ) : (
              <p className="product-meta">
                Depois de criar a conta, informe o endereço e pague com Pix ou
                cartão.
              </p>
            )}
          </section>
        </div>
        <aside
          className="cart-summary card stack"
          aria-label="Resumo do pedido"
        >
          <h2 className="h3">Resumo</h2>
          <ul className="checkout-items">
            {cart.items.map((item) => (
              <li key={item.sku}>
                <span>
                  {item.quantity} × <strong>{item.name}</strong>
                  <br />
                  <span className="product-meta">{describeVariant(item)}</span>
                </span>
                <span>{formatBRL(item.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
          {cart.unavailable.length > 0 && (
            <p className="field-error" role="alert">
              Alguns adesivos saíram da loja.{" "}
              <Link href="/carrinho">Revise o carrinho</Link>.
            </p>
          )}
          {coupon && !coupon.applied && (
            <p className="field-error">
              {coupon.code}: {coupon.reason}
            </p>
          )}
          <PriceSummary
            quantity={price.quantity}
            subtotalCents={price.subtotalCents}
            quantityDiscount={price.quantityDiscount}
            coupon={price.couponDiscount}
            shipping={
              selected
                ? selected.free
                  ? "Grátis"
                  : formatBRL(selected.priceCents)
                : "Informe o CEP"
            }
            totalCents={price.totalCents}
          />
          <p className="product-meta">
            {formatLeadTime(settings.productionDays)} depois do pagamento
            confirmado
            {selected
              ? `, mais até ${selected.deliveryDays} dias úteis de entrega`
              : ""}
            .
          </p>
          <p className="product-meta">
            <Link href="/carrinho">Alterar itens ou cupom</Link>
          </p>
        </aside>
      </div>
    </>
  );
}
