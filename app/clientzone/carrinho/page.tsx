import type { Metadata } from "next";
import Link from "next/link";
import { getCart } from "@/modules/cart";
import {
  MATERIAL_LABELS,
  SIZE_LABELS,
  formatLeadTime,
  getCatalogSettings,
  isMaterial,
  isSize,
} from "@/modules/catalog";
import { formatPostalCode } from "@/modules/shipping";
import { formatBRL, formatPercent } from "@/shared/money";
import { ProductArt } from "../../_components/product-card";
import { cartOwner, lastPostalCode } from "../../_lib/cart";
import {
  CouponForm,
  PostalCodeForm,
  QuantityForm,
  ShippingForm,
} from "./cart-forms";

export const metadata: Metadata = {
  title: "Carrinho | Paster Stick",
  robots: { index: false },
};

const variantLabel = (size: string, material: string) =>
  [
    isSize(size) ? SIZE_LABELS[size] : size,
    isMaterial(material) ? MATERIAL_LABELS[material] : material,
  ].join(" · ");

export default async function CartPage() {
  const [cart, settings, savedPostalCode] = await Promise.all([
    cartOwner().then((owner) => getCart(owner)),
    getCatalogSettings(),
    lastPostalCode(),
  ]);
  const leadTime = formatLeadTime(settings.productionDays);
  const { price, coupon, nextTier } = cart.pricing;
  const shipping = cart.shipping;

  if (cart.items.length === 0 && cart.unavailable.length === 0) {
    return (
      <section className="stack narrow empty-cart">
        <h1>Carrinho</h1>
        <p>Seu carrinho está vazio.</p>
        <p>
          <Link href="/clientzone/produtos" className="btn btn-outline">
            Ver adesivos
          </Link>
        </p>
      </section>
    );
  }

  return (
    <>
      <h1>Carrinho</h1>
      <div className="cart-layout">
        <section className="stack" aria-labelledby="cart-items">
          <h2 id="cart-items" className="visually-hidden">
            Itens
          </h2>
          {nextTier && (
            // Duas linhas curtas e fixas: a quebra não muda quando a fonte carrega (CLS)
            <p className="alert alert-accent">
              <strong>{formatPercent(nextTier.percentBps)} de desconto</strong>{" "}
              no carrinho todo
              <br />a partir de {nextTier.minQuantity} adesivos: faltam{" "}
              {nextTier.missing}.
            </p>
          )}
          <ul className="cart-items">
            {cart.items.map((item) => (
              <li key={item.sku} className="cart-item card">
                <ProductArt
                  name={item.name}
                  imageUrl={item.imageUrl}
                  size={96}
                />
                <div className="cart-item-body">
                  <Link
                    href={`/clientzone/produtos/${item.slug}`}
                    className="cart-item-name"
                  >
                    <strong>{item.name}</strong>
                  </Link>
                  <p className="product-meta">
                    {variantLabel(item.size, item.material)}
                    <br />
                    {formatBRL(item.priceCents)} cada
                  </p>
                  <QuantityForm
                    sku={item.sku}
                    name={item.name}
                    quantity={item.quantity}
                  />
                </div>
                <strong className="cart-item-total">
                  {formatBRL(item.lineTotalCents)}
                </strong>
              </li>
            ))}
          </ul>
          {cart.unavailable.length > 0 && (
            <div className="stack">
              <h2 className="h3">Indisponíveis</h2>
              <p className="product-meta">
                Estes adesivos saíram da loja e não entram no total.
              </p>
              <ul className="cart-items">
                {cart.unavailable.map((item) => (
                  <li key={item.sku} className="cart-item card is-unavailable">
                    <div className="cart-item-body">
                      <strong>{item.name}</strong>
                      <p className="product-meta">
                        {variantLabel(item.size, item.material)} ·{" "}
                        {item.quantity} un.
                      </p>
                      <QuantityForm
                        sku={item.sku}
                        name={item.name}
                        quantity={item.quantity}
                        removeOnly
                      />
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside
          className="cart-summary card stack"
          aria-label="Resumo do pedido"
        >
          <h2 className="h3">Resumo</h2>
          <PostalCodeForm
            postalCode={
              shipping?.postalCode
                ? formatPostalCode(shipping.postalCode)
                : savedPostalCode && formatPostalCode(savedPostalCode)
            }
          />
          {shipping && "error" in shipping && (
            <p className="field-error" role="alert">
              {shipping.error}
            </p>
          )}
          {shipping && "options" in shipping && (
            <>
              <ShippingForm
                options={shipping.options}
                selected={shipping.selected.service}
              />
              {shipping.missingForFreeCents !== null && (
                <p className="product-meta">
                  Faltam {formatBRL(shipping.missingForFreeCents)} em adesivos
                  para o frete grátis.
                </p>
              )}
            </>
          )}

          <CouponForm applied={coupon?.applied ? coupon.code : null} />
          {coupon && !coupon.applied && (
            <p className="field-error" role="alert">
              {coupon.code}: {coupon.reason}
            </p>
          )}

          <dl className="summary-list">
            <div>
              <dt>
                Subtotal ({price.quantity}{" "}
                {price.quantity === 1 ? "adesivo" : "adesivos"})
              </dt>
              <dd>{formatBRL(price.subtotalCents)}</dd>
            </div>
            {price.quantityDiscount && (
              <div className="discount">
                <dt>
                  Desconto por quantidade (
                  {formatPercent(price.quantityDiscount.percentBps)})
                </dt>
                <dd>− {formatBRL(price.quantityDiscount.amountCents)}</dd>
              </div>
            )}
            {price.couponDiscount && (
              <div className="discount">
                <dt>Cupom {price.couponDiscount.code}</dt>
                <dd>− {formatBRL(price.couponDiscount.amountCents)}</dd>
              </div>
            )}
            <div>
              <dt>Frete</dt>
              <dd>
                {shipping && "selected" in shipping
                  ? shipping.selected.free
                    ? "Grátis"
                    : formatBRL(shipping.selected.priceCents)
                  : "Informe o CEP"}
              </dd>
            </div>
            <div className="summary-total">
              <dt>Total</dt>
              <dd>{formatBRL(price.totalCents)}</dd>
            </div>
          </dl>
          <p className="product-meta">
            {leadTime} depois do pagamento confirmado
            {shipping && "selected" in shipping
              ? `, mais até ${shipping.selected.deliveryDays} dias úteis de entrega`
              : ""}
            .
          </p>
          <p className="product-meta">
            O pagamento (Pix e cartão) chega na próxima etapa da loja.
          </p>
        </aside>
      </div>
    </>
  );
}
