import type { Metadata } from "next";
import {
  PARTNERSHIP_TERMS,
  PARTNERSHIP_TERMS_VERSION,
  PIX_KEY_TYPES,
  PIX_KEY_TYPE_LABELS,
  getMyArtistProfile,
} from "@/modules/creator";
import { ActionForm } from "../../_components/action-form";
import { onboardingAction } from "../../_lib/creator-actions";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = {
  title: "Cadastro de artista | Paster Stick",
};

export default async function OnboardingPage() {
  const user = await guardArea("creatorzone", "/creatorzone/cadastro");
  const artist = await getMyArtistProfile(user);

  return (
    <div className="stack narrow">
      <h1>{artist ? "Repasse e termo" : "Cadastro de artista"}</h1>
      <p className="lead">
        {artist
          ? "Troque os dados que recebem os repasses. Por segurança, informe os dois de novo."
          : "Com o cadastro feito, você envia artes para a curadoria e recebe por cada adesivo vendido."}
      </p>
      <ActionForm
        action={onboardingAction}
        submitLabel={artist ? "Salvar dados de repasse" : "Concluir cadastro"}
        variant={artist ? "outline" : "cta"}
      >
        {!artist && (
          <div className="field">
            <label htmlFor="displayName">Nome artístico</label>
            <input
              id="displayName"
              name="displayName"
              required
              minLength={2}
              maxLength={60}
              defaultValue={user.name}
              aria-describedby="displayName-hint"
            />
            <p className="field-hint" id="displayName-hint">
              Como você assina as artes. Vira o endereço da sua página na loja.
            </p>
          </div>
        )}
        <div className="field">
          <label htmlFor="document">CPF ou CNPJ</label>
          <input
            id="document"
            name="document"
            required
            maxLength={20}
            autoComplete="off"
            aria-describedby="document-hint"
          />
          <p className="field-hint" id="document-hint">
            {artist ? `Atual: ${artist.maskedDocument}. ` : ""}
            De quem recebe os repasses (pessoa física, MEI ou empresa). Guardado
            cifrado.
          </p>
        </div>
        <div className="field">
          <label htmlFor="pixKeyType">Tipo da chave Pix</label>
          <select
            id="pixKeyType"
            name="pixKeyType"
            required
            defaultValue={artist?.pixKeyType ?? "CPF"}
          >
            {PIX_KEY_TYPES.map((type) => (
              <option key={type} value={type}>
                {PIX_KEY_TYPE_LABELS[type]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="pixKey">Chave Pix</label>
          <input
            id="pixKey"
            name="pixKey"
            required
            maxLength={100}
            autoComplete="off"
            aria-describedby="pixKey-hint"
          />
          <p className="field-hint" id="pixKey-hint">
            {artist ? `Atual: ${artist.maskedPixKey}. ` : ""}
            Os repasses são mensais, a partir de R$ 50 disponíveis.
          </p>
        </div>
        <section className="card stack terms" aria-labelledby="terms-title">
          <h2 id="terms-title" className="h3">
            Termo de parceria{" "}
            <span className="product-meta">
              versão {PARTNERSHIP_TERMS_VERSION}
            </span>
          </h2>
          {PARTNERSHIP_TERMS.map((clause) => (
            <div key={clause.title}>
              <h3 className="terms-clause">{clause.title}</h3>
              <p>{clause.body}</p>
            </div>
          ))}
        </section>
        <label className="check">
          <input type="checkbox" name="acceptTerms" required />
          Li e aceito o termo de parceria (versão {PARTNERSHIP_TERMS_VERSION})
        </label>
      </ActionForm>
    </div>
  );
}
