"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { formatBRL, formatPercent } from "@/shared/money";
import { miniCartAction, updateMiniCartAction } from "../_lib/cart-actions";
import type { MiniCart } from "../_lib/mini-cart";
import { Drawer } from "./drawer";
import { BagIcon } from "./icons";

/** Evento que abre o carrinho (ex.: depois de "Adicionar ao carrinho"). */
export const OPEN_CART_EVENT = "carrinho:abrir";

/**
 * Ícone do carrinho com o contador e o resumo num painel lateral. O resumo é
 * buscado no servidor a cada abertura (preço nunca calculado no navegador);
 * sem JavaScript, o ícone leva à página do carrinho.
 */
export function CartDrawer({ count }: { count: number }) {
  const [cart, setCart] = useState<MiniCart | null>(null);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const load = () =>
    startTransition(async () => {
      setError(undefined);
      setCart(await miniCartAction());
    });

  const change = (sku: string, quantity: number) =>
    startTransition(async () => {
      const result = await updateMiniCartAction(sku, quantity);
      setCart(result.cart);
      setError(result.error);
    });

  return (
    <Drawer
      title="Seu carrinho"
      trigger={
        <>
          <BagIcon />
          {count > 0 && (
            <span className="cart-badge" aria-hidden="true">
              {count > 99 ? "99+" : count}
            </span>
          )}
        </>
      }
      triggerLabel={count ? `Carrinho, ${count} itens` : "Carrinho"}
      triggerClassName="icon-button cart-button"
      fallbackHref="/carrinho"
      openEvent={OPEN_CART_EVENT}
      onOpen={load}
    >
      <div className="mini-cart" aria-busy={pending}>
        {!cart ? (
          <p className="muted">Carregando…</p>
        ) : cart.items.length === 0 ? (
          <div className="stack">
            <p>Seu carrinho está vazio.</p>
            <Link href="/adesivos" className="btn btn-outline">
              Ver adesivos
            </Link>
          </div>
        ) : (
          <>
            <MiniCartProgress cart={cart} />
            <ul className="mini-cart-items">
              {cart.items.map((item) => (
                <li key={item.sku} className="mini-cart-item">
                  <div className="stack-xs">
                    <Link href={`/adesivos/${item.slug}`}>
                      <strong>{item.name}</strong>
                    </Link>
                    <span className="product-meta">{item.label}</span>
                    <div className="mini-cart-qty">
                      <button
                        type="button"
                        className="icon-button qty-button"
                        aria-label={`Diminuir ${item.name}`}
                        disabled={pending || item.quantity <= 1}
                        onClick={() => change(item.sku, item.quantity - 1)}
                      >
                        −
                      </button>
                      <span className="mini-cart-count">
                        {item.quantity}
                        <span className="visually-hidden"> unidades</span>
                      </span>
                      <button
                        type="button"
                        className="icon-button qty-button"
                        aria-label={`Aumentar ${item.name}`}
                        disabled={pending}
                        onClick={() => change(item.sku, item.quantity + 1)}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        className="link-button"
                        disabled={pending}
                        onClick={() => change(item.sku, 0)}
                      >
                        Remover
                        <span className="visually-hidden"> {item.name}</span>
                      </button>
                    </div>
                  </div>
                  <strong>{formatBRL(item.lineTotalCents)}</strong>
                </li>
              ))}
            </ul>
            {cart.unavailable > 0 && (
              <p className="muted">
                Há itens que saíram da loja: veja no carrinho.
              </p>
            )}
            {error && (
              <p className="field-error" role="alert">
                {error}
              </p>
            )}
            <dl className="mini-cart-total">
              {cart.discountCents > 0 && (
                <>
                  <dt>Descontos</dt>
                  <dd>− {formatBRL(cart.discountCents)}</dd>
                </>
              )}
              <dt>Subtotal ({cart.quantity} adesivos)</dt>
              <dd>
                <strong>{formatBRL(cart.itemsTotalCents)}</strong>
              </dd>
            </dl>
            <p className="product-meta">Frete calculado no carrinho.</p>
            <div className="stack">
              <Link href="/checkout" className="btn btn-cta">
                Finalizar compra
              </Link>
              <Link href="/carrinho" className="btn btn-outline">
                Ver carrinho
              </Link>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}

function MiniCartProgress({ cart }: { cart: MiniCart }) {
  return (
    <div className="stack-xs mini-cart-progress" role="status">
      {cart.missingForFreeCents !== null &&
        (cart.missingForFreeCents === 0 ? (
          <p>
            <strong>Frete grátis</strong> no serviço mais barato.
          </p>
        ) : (
          <p>
            Faltam <strong>{formatBRL(cart.missingForFreeCents)}</strong> para o
            frete grátis.
          </p>
        ))}
      {cart.nextTier && (
        <p>
          Mais <strong>{cart.nextTier.missing}</strong>{" "}
          {cart.nextTier.missing === 1 ? "adesivo" : "adesivos"} e o carrinho
          todo ganha {formatPercent(cart.nextTier.percentBps)} de desconto.
        </p>
      )}
    </div>
  );
}
