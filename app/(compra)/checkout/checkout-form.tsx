"use client";

import { startTransition, useActionState, useState } from "react";
import type { ShippingChoice } from "@/modules/cart";
import { FormFeedback, type ActionState } from "../../_components/action-form";
import { DeviceIdField } from "../../_components/device-id";
import {
  checkoutPostalCodeAction,
  placeOrderAction,
  type PostalCodeState,
} from "../../_lib/checkout-actions";
import { ShippingForm } from "../../_components/cart-forms";

const UFS = [
  "AC",
  "AL",
  "AM",
  "AP",
  "BA",
  "CE",
  "DF",
  "ES",
  "GO",
  "MA",
  "MG",
  "MS",
  "MT",
  "PA",
  "PB",
  "PE",
  "PI",
  "PR",
  "RJ",
  "RN",
  "RO",
  "RR",
  "RS",
  "SC",
  "SE",
  "SP",
  "TO",
];

/** Entrega e pagamento: CEP (preenche o endereço e o frete), endereço e meio. */
export function CheckoutForm({
  recipient,
  installments,
  buyer,
  postalCode,
  shippingPostalCode,
  shipping,
  shippingError,
  totalCents,
  antifraud,
  checkoutKey,
}: {
  recipient: string;
  /** "em até 3 vezes" ou "à vista" (regra do /adm/pagamentos). */
  installments: string;
  /** CPF e celular do último pedido (já formatados), para não pedir de novo. */
  buyer: { document: string; phone: string } | null;
  postalCode: string | null;
  /** CEP do frete calculado (8 dígitos), ou null sem frete. */
  shippingPostalCode: string | null;
  shipping: { options: ShippingChoice[]; selected: string } | null;
  shippingError: string | null;
  totalCents: number;
  /** Gateway real: carrega o script de Device ID do Mercado Pago. */
  antifraud: boolean;
  /** Chave única deste checkout: o envio repetido não cria outro pedido. */
  checkoutKey: string;
}) {
  const [cepState, cepAction, cepPending] = useActionState<
    PostalCodeState,
    FormData
  >(checkoutPostalCodeAction, {});
  const [state, action, pending] = useActionState<ActionState, FormData>(
    placeOrderAction,
    {},
  );
  const [method, setMethod] = useState<"PIX" | "CARTAO">("PIX");
  const found = cepState.address;

  return (
    <>
      <form action={cepAction} className="stack">
        <div className="buy-row">
          <div className="field">
            <label htmlFor="checkout-cep">CEP</label>
            <input
              id="checkout-cep"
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
          <button className="btn btn-outline" disabled={cepPending}>
            {cepPending ? "Buscando…" : "Buscar CEP"}
          </button>
        </div>
        <FormFeedback state={{ error: cepState.error }} />
        {found === null && (
          <p className="field-hint" role="status">
            Não encontramos o endereço deste CEP. Preencha abaixo.
          </p>
        )}
      </form>
      {shippingError && (
        <p className="field-error" role="alert">
          {shippingError}
        </p>
      )}
      {shipping && (
        <ShippingForm options={shipping.options} selected={shipping.selected} />
      )}
      {shippingPostalCode ? (
        <form
          action={action}
          // Envia sem o reset automático do React: se o servidor recusar
          // (CPF, total mudou…), o cliente não perde o que digitou
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => action(data));
          }}
          className="stack"
          key={found?.postalCode}
        >
          <input type="hidden" name="postalCode" value={shippingPostalCode} />
          <input type="hidden" name="expectedTotalCents" value={totalCents} />
          <input type="hidden" name="checkoutKey" value={checkoutKey} />
          <DeviceIdField enabled={antifraud} />
          <div className="checkout-row">
            <div className="field">
              <label htmlFor="document">CPF</label>
              <input
                id="document"
                name="document"
                inputMode="numeric"
                autoComplete="off"
                placeholder="000.000.000-00"
                maxLength={14}
                defaultValue={buyer?.document}
                aria-describedby="buyer-hint"
                required
              />
            </div>
            <div className="field">
              <label htmlFor="phone">Celular</label>
              <input
                id="phone"
                name="phone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(11) 91234-5678"
                maxLength={20}
                defaultValue={buyer?.phone}
                aria-describedby="buyer-hint"
                required
              />
            </div>
          </div>
          <p id="buyer-hint" className="field-hint">
            De quem compra. Vão só para o Mercado Pago aprovar o pagamento e
            para falarmos com você sobre a entrega.
          </p>
          <div className="field">
            <label htmlFor="recipient">Quem recebe</label>
            <input
              id="recipient"
              name="recipient"
              autoComplete="name"
              defaultValue={recipient}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="street">Rua</label>
            <input
              id="street"
              name="street"
              autoComplete="address-line1"
              defaultValue={found?.street}
              required
            />
          </div>
          <div className="checkout-row">
            <div className="field">
              <label htmlFor="number">Número</label>
              <input
                id="number"
                name="number"
                inputMode="numeric"
                maxLength={20}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="complement">Complemento (opcional)</label>
              <input
                id="complement"
                name="complement"
                autoComplete="address-line2"
                maxLength={60}
              />
            </div>
          </div>
          <div className="field">
            <label htmlFor="district">Bairro</label>
            <input
              id="district"
              name="district"
              defaultValue={found?.district}
              required
            />
          </div>
          <div className="checkout-row">
            <div className="field">
              <label htmlFor="city">Cidade</label>
              <input
                id="city"
                name="city"
                autoComplete="address-level2"
                defaultValue={found?.city}
                required
              />
            </div>
            <div className="field field-uf">
              <label htmlFor="state">UF</label>
              <select
                id="state"
                name="state"
                autoComplete="address-level1"
                defaultValue={found?.state ?? ""}
                required
              >
                <option value="" disabled>
                  UF
                </option>
                {UFS.map((uf) => (
                  <option key={uf}>{uf}</option>
                ))}
              </select>
            </div>
          </div>
          <fieldset className="shipping-options">
            <legend>Pagamento</legend>
            <label className="shipping-option">
              <input
                type="radio"
                name="paymentMethod"
                value="PIX"
                checked={method === "PIX"}
                onChange={() => setMethod("PIX")}
              />
              <span>
                <strong>Pix</strong>
                <span className="product-meta"> · aprovação na hora</span>
              </span>
              <span className="tag">Recomendado</span>
            </label>
            <label className="shipping-option">
              <input
                type="radio"
                name="paymentMethod"
                value="CARTAO"
                checked={method === "CARTAO"}
                onChange={() => setMethod("CARTAO")}
              />
              <span>
                <strong>Cartão de crédito ou débito</strong>
                <span className="product-meta"> · crédito {installments}</span>
              </span>
            </label>
          </fieldset>
          <FormFeedback state={state} />
          <button className="btn btn-cta" disabled={pending}>
            {pending ? "Finalizando…" : "Finalizar compra"}
          </button>
          <p className="product-meta">
            {method === "PIX"
              ? "Na próxima tela aparece o QR Code do Pix, válido por 30 minutos."
              : "Na próxima tela você informa o cartão em ambiente seguro do Mercado Pago."}
          </p>
        </form>
      ) : (
        !shippingError && (
          <p className="product-meta">
            Informe o CEP para calcular o frete e preencher o endereço.
          </p>
        )
      )}
    </>
  );
}
