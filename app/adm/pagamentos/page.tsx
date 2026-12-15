import type { Metadata } from "next";
import {
  INSTALLMENTS_LIMIT,
  getInstallmentSettings,
  installmentsAllowed,
} from "@/modules/payment";
import { formatBRL } from "@/shared/money";
import { ActionForm } from "../../_components/action-form";
import { reaisField } from "../../_lib/money-input";
import { updateInstallmentsAction } from "../../_lib/payment-settings-actions";

export const metadata: Metadata = {
  title: "Pagamentos | Paster Stick",
};

/** Exemplos de pedido para mostrar o efeito da regra. */
const EXAMPLES = [2_500, 8_000, 20_000];

export default async function PaymentSettingsPage() {
  const settings = await getInstallmentSettings();
  return (
    <>
      <h1>Pagamentos</h1>
      <section className="card stack narrow" aria-labelledby="installments">
        <h2 id="installments" className="h3">
          Parcelamento no cartão de crédito
        </h2>
        <p className="field-hint">
          Vale para os próximos pagamentos. Débito é sempre à vista. Os juros
          das parcelas seguem a configuração da conta no Mercado Pago.
        </p>
        <ActionForm
          action={updateInstallmentsAction}
          submitLabel="Salvar parcelamento"
          variant="outline"
        >
          <div className="field">
            <label htmlFor="maxInstallments">Parcelas no máximo</label>
            <select
              id="maxInstallments"
              name="maxInstallments"
              defaultValue={settings.maxInstallments}
            >
              {Array.from({ length: INSTALLMENTS_LIMIT }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i === 0 ? "1 (só à vista)" : `${i + 1} vezes`}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="minInstallment">Parcela mínima (R$)</label>
            <input
              id="minInstallment"
              name="minInstallment"
              inputMode="decimal"
              placeholder="Deixe vazio para não ter mínimo"
              defaultValue={
                settings.minInstallmentCents !== null
                  ? reaisField(settings.minInstallmentCents)
                  : ""
              }
              aria-describedby="min-hint"
            />
            <p className="field-hint" id="min-hint">
              Pedido pequeno parcela menos: nenhuma parcela fica abaixo deste
              valor.
            </p>
          </div>
        </ActionForm>
        <div className="table-wrap">
          <table className="table">
            <caption>Como fica hoje</caption>
            <thead>
              <tr>
                <th scope="col">Pedido de</th>
                <th scope="col">Parcela em até</th>
              </tr>
            </thead>
            <tbody>
              {EXAMPLES.map((cents) => {
                const n = installmentsAllowed(settings, cents);
                return (
                  <tr key={cents}>
                    <td>{formatBRL(cents)}</td>
                    <td>
                      {n === 1
                        ? "à vista"
                        : `${n} × ${formatBRL(Math.ceil(cents / n))}`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
