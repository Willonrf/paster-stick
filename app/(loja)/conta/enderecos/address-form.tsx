"use client";

import { startTransition, useActionState } from "react";
import type { SavedAddress } from "@/modules/ordering";
import {
  FormFeedback,
  type ActionState,
} from "../../../_components/action-form";
import { AddressFields } from "../../../_components/address-fields";
import {
  lookupPostalCodeAction,
  saveAddressAction,
  type AddressLookupState,
} from "../../../_lib/address-actions";

const formatCep = (cep: string) => `${cep.slice(0, 5)}-${cep.slice(5)}`;

/**
 * Endereço novo ou em edição: o CEP busca rua, bairro e cidade (formulário à
 * parte), e o resto se completa à mão. O envio roda numa transição para o
 * React não limpar o que foi digitado se o servidor recusar.
 */
export function AddressForm({
  editing,
  recipient,
}: {
  editing: SavedAddress | null;
  /** Nome da conta, sugerido em "Quem recebe" no endereço novo. */
  recipient: string;
}) {
  const [lookup, lookupAction, looking] = useActionState<
    AddressLookupState,
    FormData
  >(lookupPostalCodeAction, {});
  const [state, saveAction, saving] = useActionState<ActionState, FormData>(
    saveAddressAction,
    {},
  );
  const postalCode = lookup.postalCode ?? editing?.address.postalCode;
  const found = lookup.address;
  const values =
    found || lookup.postalCode
      ? {
          recipient: editing?.address.recipient ?? recipient,
          street: found?.street,
          district: found?.district,
          city: found?.city,
          state: found?.state,
        }
      : (editing?.address ?? { recipient });

  return (
    <>
      <form action={lookupAction} className="stack">
        <div className="buy-row">
          <div className="field">
            <label htmlFor="address-cep">CEP</label>
            <input
              id="address-cep"
              name="postalCode"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              maxLength={9}
              required
              defaultValue={postalCode ? formatCep(postalCode) : ""}
            />
          </div>
          <button className="btn btn-outline" disabled={looking}>
            {looking ? "Buscando…" : "Buscar CEP"}
          </button>
        </div>
        <FormFeedback state={{ error: lookup.error }} />
        {lookup.postalCode && found === null && (
          <p className="field-hint" role="status">
            Não encontramos o endereço deste CEP. Preencha abaixo.
          </p>
        )}
      </form>
      {postalCode ? (
        <form
          key={`${postalCode}-${found?.street}`}
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            startTransition(() => saveAction(data));
          }}
        >
          <input type="hidden" name="id" value={editing?.id ?? ""} />
          <input type="hidden" name="postalCode" value={postalCode} />
          <div className="field">
            <label htmlFor="label">Apelido (opcional)</label>
            <input
              id="label"
              name="label"
              maxLength={30}
              placeholder="Casa, Trabalho…"
              defaultValue={editing?.label ?? ""}
            />
          </div>
          <AddressFields values={values} />
          {!editing?.isDefault && (
            <label className="check">
              <input type="checkbox" name="makeDefault" />
              Usar como endereço padrão
            </label>
          )}
          <FormFeedback state={state} />
          <button className="btn btn-cta" disabled={saving}>
            {saving ? "Guardando…" : "Guardar endereço"}
          </button>
        </form>
      ) : (
        <p className="product-meta">
          Informe o CEP para preencher a rua, o bairro e a cidade.
        </p>
      )}
    </>
  );
}
