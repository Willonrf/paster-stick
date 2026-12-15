"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import { formatBRL } from "@/shared/money";
import {
  FormFeedback,
  type ActionState,
} from "../../../_components/action-form";
import { OPEN_CART_EVENT } from "../../../_components/cart-drawer";
import {
  addToCartAction,
  estimateShippingAction,
  type EstimateState,
} from "../../../_lib/cart-actions";

export interface BuyOption {
  sku: string;
  label: string;
  priceCents: number;
}

/** Escolha de variante e quantidade, adicionar ao carrinho e frete por CEP. */
export function BuyBox({
  options,
  postalCode,
  leadTime,
}: {
  options: BuyOption[];
  postalCode: string | null;
  leadTime: string;
}) {
  const [sku, setSku] = useState(options[0]?.sku ?? "");
  const [quantity, setQuantity] = useState("1");
  const [added, add, adding] = useActionState<ActionState, FormData>(
    addToCartAction,
    {},
  );
  const [estimate, quote, quoting] = useActionState<EstimateState, FormData>(
    estimateShippingAction,
    {},
  );
  const selected = options.find((o) => o.sku === sku);

  // No celular, quando o botão principal sai da tela, uma barra fixa no
  // rodapé mostra o preço e envia o mesmo formulário
  const mainButton = useRef<HTMLButtonElement>(null);
  const [showBar, setShowBar] = useState(false);
  useEffect(() => {
    const button = mainButton.current;
    if (!button) return;
    const observer = new IntersectionObserver(([entry]) =>
      setShowBar(!entry.isIntersecting),
    );
    observer.observe(button);
    return () => observer.disconnect();
  }, []);

  // Adicionou: abre o carrinho lateral com o resumo (o aviso fica na página)
  useEffect(() => {
    if (added.message) window.dispatchEvent(new Event(OPEN_CART_EVENT));
  }, [added]);

  return (
    <div className="buy-box card stack">
      <form action={add} className="stack" id="buy-form">
        <div className="field">
          <label htmlFor="sku">Tamanho e material</label>
          <select
            id="sku"
            name="sku"
            value={sku}
            onChange={(e) => setSku(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.sku} value={o.sku}>
                {o.label} · {formatBRL(o.priceCents)}
              </option>
            ))}
          </select>
        </div>
        <div className="buy-row">
          <div className="field field-qty">
            <label htmlFor="quantity">Quantidade</label>
            <input
              id="quantity"
              name="quantity"
              type="number"
              inputMode="numeric"
              min={1}
              max={999}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <button ref={mainButton} className="btn btn-cta" disabled={adding}>
            {adding ? "Adicionando…" : "Adicionar ao carrinho"}
          </button>
        </div>
        {selected && Number(quantity) > 1 && (
          <p className="product-meta">
            {quantity} × {formatBRL(selected.priceCents)} ={" "}
            {formatBRL(selected.priceCents * Number(quantity))}, antes dos
            descontos por quantidade.
          </p>
        )}
        <FormFeedback state={{ error: added.error }} />
        {added.message && (
          <p className="alert" role="status">
            {added.message} <Link href="/carrinho">Ver carrinho</Link>
          </p>
        )}
      </form>

      {showBar && selected && (
        <div className="buy-bar">
          <span>
            {selected.label}
            <br />
            <strong>{formatBRL(selected.priceCents)}</strong>
          </span>
          <button form="buy-form" className="btn btn-cta" disabled={adding}>
            {adding ? "Adicionando…" : "Adicionar"}
          </button>
        </div>
      )}

      <form action={quote} className="stack shipping-estimate">
        <input type="hidden" name="sku" value={sku} />
        <input type="hidden" name="quantity" value={quantity} />
        <div className="buy-row">
          <div className="field">
            <label htmlFor="estimate-cep">Calcular frete</label>
            <input
              id="estimate-cep"
              name="postalCode"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              maxLength={9}
              required
              defaultValue={postalCode ?? ""}
            />
          </div>
          <button className="btn btn-outline" disabled={quoting}>
            {quoting ? "Calculando…" : "Calcular"}
          </button>
        </div>
        <FormFeedback state={{ error: estimate.error }} />
        {estimate.options && (
          <ShippingList options={estimate.options} leadTime={leadTime} />
        )}
      </form>
    </div>
  );
}

export function ShippingList({
  options,
  leadTime,
}: {
  options: NonNullable<EstimateState["options"]>;
  leadTime: string;
}) {
  return (
    <div role="status">
      <ul className="shipping-list" aria-label="Opções de frete">
        {options.map((o) => (
          <li key={o.service}>
            <span>
              <strong>{o.label}</strong>
              <span className="product-meta">
                {" "}
                · entrega em até {o.deliveryDays} dias úteis
              </span>
            </span>
            <strong>{o.free ? "Grátis" : formatBRL(o.priceCents)}</strong>
          </li>
        ))}
      </ul>
      <p className="product-meta">{leadTime} antes do envio.</p>
    </div>
  );
}
