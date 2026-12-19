/** Mesma lista de `UFS` do ordering (aqui sem importar o módulo no navegador). */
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

export interface AddressValues {
  recipient?: string;
  street?: string;
  number?: string;
  complement?: string | null;
  district?: string;
  city?: string;
  state?: string;
}

/**
 * Quem recebe, rua, número, complemento, bairro, cidade e UF (checkout e
 * /conta/enderecos). O CEP fica fora: cada tela o busca do seu jeito.
 */
export function AddressFields({ values = {} }: { values?: AddressValues }) {
  return (
    <>
      <div className="field">
        <label htmlFor="recipient">Quem recebe</label>
        <input
          id="recipient"
          name="recipient"
          autoComplete="name"
          defaultValue={values.recipient}
          required
        />
      </div>
      <div className="field">
        <label htmlFor="street">Rua</label>
        <input
          id="street"
          name="street"
          autoComplete="address-line1"
          defaultValue={values.street}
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
            defaultValue={values.number}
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
            defaultValue={values.complement ?? undefined}
          />
        </div>
      </div>
      <div className="field">
        <label htmlFor="district">Bairro</label>
        <input
          id="district"
          name="district"
          defaultValue={values.district}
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
            defaultValue={values.city}
            required
          />
        </div>
        <div className="field field-uf">
          <label htmlFor="state">UF</label>
          <select
            id="state"
            name="state"
            autoComplete="address-level1"
            defaultValue={values.state ?? ""}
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
    </>
  );
}
