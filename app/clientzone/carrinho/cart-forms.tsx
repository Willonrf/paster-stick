"use client";

import { useActionState, useRef } from "react";
import { formatBRL } from "@/shared/money";
import { FormFeedback, type ActionState } from "../../_components/action-form";
import {
  couponAction,
  postalCodeAction,
  selectShippingAction,
  updateCartItemAction,
} from "../../_lib/cart-actions";
import type { ShippingChoice } from "@/modules/cart";

const useCartAction = (
  action: (state: ActionState, form: FormData) => Promise<ActionState>,
) => useActionState<ActionState, FormData>(action, {});

export function QuantityForm({
  sku,
  name,
  quantity,
  removeOnly = false,
}: {
  sku: string;
  name: string;
  quantity: number;
  removeOnly?: boolean;
}) {
  const [state, action, pending] = useCartAction(updateCartItemAction);
  return (
    <form action={action} className="cart-qty">
      <input type="hidden" name="sku" value={sku} />
      {!removeOnly && (
        <>
          <input
            name="quantity"
            type="number"
            inputMode="numeric"
            min={1}
            max={999}
            required
            defaultValue={quantity}
            key={quantity}
            aria-label={`Quantidade de ${name}`}
          />
          <button className="btn btn-outline btn-sm" disabled={pending}>
            Atualizar
          </button>
        </>
      )}
      <button
        className="btn-link"
        name="remove"
        value="1"
        formNoValidate
        disabled={pending}
        aria-label={`Remover ${name}`}
      >
        Remover
      </button>
      <FormFeedback state={state} />
    </form>
  );
}

export function CouponForm({ applied }: { applied: string | null }) {
  const [state, action, pending] = useCartAction(couponAction);
  if (applied) {
    return (
      <form action={action} className="inline-form">
        <span>
          Cupom <strong>{applied}</strong>
        </span>
        <button className="btn-link" name="remove" value="1" disabled={pending}>
          Remover cupom
        </button>
        <FormFeedback state={state} />
      </form>
    );
  }
  return (
    <form action={action} className="stack">
      <div className="buy-row">
        <div className="field">
          <label htmlFor="coupon">Cupom de desconto</label>
          <input
            id="coupon"
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            maxLength={30}
            required
          />
        </div>
        <button className="btn btn-outline" disabled={pending}>
          Aplicar
        </button>
      </div>
      <FormFeedback state={state} />
    </form>
  );
}

export function PostalCodeForm({ postalCode }: { postalCode: string | null }) {
  const [state, action, pending] = useCartAction(postalCodeAction);
  return (
    <form action={action} className="stack">
      <div className="buy-row">
        <div className="field">
          <label htmlFor="cart-cep">CEP de entrega</label>
          <input
            id="cart-cep"
            name="postalCode"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            maxLength={9}
            required
            defaultValue={postalCode ?? ""}
            key={postalCode}
          />
        </div>
        <button className="btn btn-outline" disabled={pending}>
          {pending ? "Calculando…" : "Calcular frete"}
        </button>
      </div>
      <FormFeedback state={state} />
    </form>
  );
}

/** Opções de frete; trocar a opção já salva a escolha. */
export function ShippingForm({
  options,
  selected,
}: {
  options: ShippingChoice[];
  selected: string;
}) {
  const [state, action, pending] = useCartAction(selectShippingAction);
  const form = useRef<HTMLFormElement>(null);
  return (
    <form action={action} ref={form}>
      <fieldset className="shipping-options" disabled={pending}>
        <legend>Frete</legend>
        {options.map((o) => (
          <label key={o.service} className="shipping-option">
            <input
              type="radio"
              name="service"
              value={o.service}
              defaultChecked={o.service === selected}
              onChange={() => form.current?.requestSubmit()}
            />
            <span>
              <strong>{o.label}</strong>
              <span className="product-meta">
                {" "}
                · até {o.deliveryDays} dias úteis
              </span>
            </span>
            <span className="shipping-price">
              {o.free ? (
                <>
                  <s className="product-meta">
                    {formatBRL(o.carrierPriceCents)}
                  </s>{" "}
                  Grátis
                </>
              ) : (
                formatBRL(o.priceCents)
              )}
            </span>
          </label>
        ))}
      </fieldset>
      <noscript>
        <button className="btn btn-outline btn-sm">Usar este frete</button>
      </noscript>
      <FormFeedback state={state} />
    </form>
  );
}
