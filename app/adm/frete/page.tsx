import type { Metadata } from "next";
import {
  formatPostalCode,
  getSender,
  getShippingSettings,
} from "@/modules/shipping";
import { ActionForm } from "../../_components/action-form";
import { reaisField } from "../../_lib/money-input";
import { updateShippingSettingsAction } from "../../_lib/pricing-actions";
import { updateSenderAction } from "../../_lib/shipping-actions";

const SENDER_FIELDS = [
  {
    name: "name",
    label: "Nome ou razão social",
    max: 100,
    auto: "organization",
  },
  { name: "companyDocument", label: "CNPJ", max: 18, numeric: true },
  {
    name: "stateRegister",
    label: "Inscrição estadual (vazio = isento)",
    max: 20,
    optional: true,
  },
  {
    name: "phone",
    label: "Telefone com DDD",
    max: 20,
    type: "tel",
    auto: "tel",
  },
  { name: "email", label: "E-mail", max: 120, type: "email", auto: "email" },
  { name: "street", label: "Rua", max: 120, auto: "address-line1" },
  { name: "number", label: "Número", max: 20 },
  { name: "complement", label: "Complemento", max: 60, optional: true },
  { name: "district", label: "Bairro", max: 80 },
  { name: "city", label: "Cidade", max: 80, auto: "address-level2" },
  { name: "state", label: "UF", max: 2, auto: "address-level1" },
] as const;

export const metadata: Metadata = { title: "Frete | Paster Stick" };

export default async function ShippingSettingsPage() {
  const [settings, sender] = await Promise.all([
    getShippingSettings(),
    getSender(),
  ]);
  return (
    <div className="stack">
      <h1>Frete</h1>
      <section
        className="card stack narrow"
        aria-label="Configurações de frete"
      >
        <p className="field-hint">
          Cotação dos Correios (PAC e SEDEX) pelo Melhor Envio, para o pacote
          calculado pela quantidade de adesivos.
        </p>
        <ActionForm
          action={updateShippingSettingsAction}
          submitLabel="Salvar"
          variant="outline"
        >
          <div className="field">
            <label htmlFor="originPostalCode">CEP de origem</label>
            <input
              id="originPostalCode"
              name="originPostalCode"
              inputMode="numeric"
              placeholder="00000-000"
              maxLength={9}
              defaultValue={
                settings.originPostalCode
                  ? formatPostalCode(settings.originPostalCode)
                  : ""
              }
              aria-describedby="origin-hint"
            />
            <p className="field-hint" id="origin-hint">
              De onde saem os pacotes. Sem ele, a loja não calcula frete.
            </p>
          </div>
          <div className="field">
            <label htmlFor="freeShippingMin">
              Frete grátis a partir de (R$)
            </label>
            <input
              id="freeShippingMin"
              name="freeShippingMin"
              inputMode="decimal"
              placeholder="Deixe vazio para desligar"
              defaultValue={
                settings.freeShippingMinCents !== null
                  ? reaisField(settings.freeShippingMinCents)
                  : ""
              }
              aria-describedby="free-hint"
            />
            <p className="field-hint" id="free-hint">
              Vale para o valor dos adesivos já com descontos; zera o frete mais
              barato.
            </p>
          </div>
        </ActionForm>
      </section>
      <section className="card stack narrow" aria-labelledby="sender-title">
        <h2 id="sender-title" className="h3">
          Remetente das etiquetas
        </h2>
        <p className="field-hint">
          Dados da loja impressos na etiqueta do Melhor Envio, com o CEP de
          origem acima. Sem eles, a compra de etiquetas fica bloqueada.
        </p>
        <ActionForm
          action={updateSenderAction}
          submitLabel="Salvar remetente"
          variant="outline"
        >
          {SENDER_FIELDS.map((f) => (
            <div className="field" key={f.name}>
              <label htmlFor={`sender-${f.name}`}>{f.label}</label>
              <input
                id={`sender-${f.name}`}
                name={f.name}
                type={"type" in f ? f.type : "text"}
                inputMode={"numeric" in f ? "numeric" : undefined}
                autoComplete={"auto" in f ? f.auto : "off"}
                maxLength={f.max}
                required={!("optional" in f)}
                defaultValue={sender?.[f.name] ?? ""}
              />
            </div>
          ))}
        </ActionForm>
      </section>
    </div>
  );
}
