import { formatBRL, formatPercent } from "@/shared/money";

/** Resumo de valores (carrinho, checkout e pedido), sempre vindo do servidor. */
export function PriceSummary({
  quantity,
  subtotalCents,
  quantityDiscount,
  coupon,
  discountCents,
  shipping,
  totalCents,
}: {
  quantity: number;
  subtotalCents: number;
  quantityDiscount?: { percentBps: number; amountCents: number } | null;
  coupon?: { code: string; amountCents: number } | null;
  /** Desconto total, quando não há o detalhe por tipo (pedido gravado). */
  discountCents?: number;
  /** Texto do frete ("Grátis", "R$ 12,90", "Informe o CEP"). */
  shipping: string;
  totalCents: number;
}) {
  return (
    <dl className="summary-list">
      <div>
        <dt>
          Subtotal ({quantity} {quantity === 1 ? "adesivo" : "adesivos"})
        </dt>
        <dd>{formatBRL(subtotalCents)}</dd>
      </div>
      {quantityDiscount && (
        <div className="discount">
          <dt>
            Desconto por quantidade (
            {formatPercent(quantityDiscount.percentBps)})
          </dt>
          <dd>− {formatBRL(quantityDiscount.amountCents)}</dd>
        </div>
      )}
      {coupon && (
        <div className="discount">
          <dt>Cupom {coupon.code}</dt>
          <dd>− {formatBRL(coupon.amountCents)}</dd>
        </div>
      )}
      {!quantityDiscount && !coupon && !!discountCents && (
        <div className="discount">
          <dt>Descontos</dt>
          <dd>− {formatBRL(discountCents)}</dd>
        </div>
      )}
      <div>
        <dt>Frete</dt>
        <dd>{shipping}</dd>
      </div>
      <div className="summary-total">
        <dt>Total</dt>
        <dd>{formatBRL(totalCents)}</dd>
      </div>
    </dl>
  );
}
