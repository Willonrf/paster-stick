import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getMyArtistProfile } from "@/modules/creator";
import { ActionForm } from "../../_components/action-form";
import { updateProfileAction } from "../../_lib/creator-actions";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = { title: "Perfil | Paster Stick" };

export default async function ProfilePage() {
  const user = await guardArea("creatorzone", "/creatorzone/perfil");
  const artist = await getMyArtistProfile(user);
  if (!artist) redirect("/creatorzone/cadastro");
  const links = artist.socialLinks;

  return (
    <div className="stack narrow">
      <h1>Perfil público</h1>
      <p className="lead">
        É o que os fãs veem na sua página da loja: quem você é, como cria e onde
        te encontrar.
      </p>
      <ActionForm
        action={updateProfileAction}
        submitLabel="Salvar perfil"
        variant="outline"
      >
        <div className="field">
          <label htmlFor="displayName">Nome artístico</label>
          <input
            id="displayName"
            name="displayName"
            required
            minLength={2}
            maxLength={60}
            defaultValue={artist.displayName}
            aria-describedby="displayName-hint"
          />
          <p className="field-hint" id="displayName-hint">
            O endereço da página continua /clientzone/artistas/{artist.slug}.
          </p>
        </div>
        <div className="field">
          <label htmlFor="bio">Bio</label>
          <textarea
            id="bio"
            name="bio"
            rows={5}
            maxLength={1000}
            defaultValue={artist.bio ?? ""}
            aria-describedby="bio-hint"
          />
          <p className="field-hint" id="bio-hint">
            Até 1000 caracteres. Sua história, seu traço, o que te inspira.
          </p>
        </div>
        <div className="field">
          <label htmlFor="avatarUrl">Foto (endereço https://)</label>
          <input
            id="avatarUrl"
            name="avatarUrl"
            type="url"
            maxLength={300}
            defaultValue={artist.avatarUrl ?? ""}
            placeholder="https://"
          />
        </div>
        <div className="field">
          <label htmlFor="instagram">Instagram</label>
          <input
            id="instagram"
            name="instagram"
            maxLength={31}
            placeholder="@seu.nome"
            defaultValue={links.instagram ? `@${links.instagram}` : ""}
          />
        </div>
        <div className="field">
          <label htmlFor="tiktok">TikTok</label>
          <input
            id="tiktok"
            name="tiktok"
            maxLength={25}
            placeholder="@seu.nome"
            defaultValue={links.tiktok ? `@${links.tiktok}` : ""}
          />
        </div>
        <div className="field">
          <label htmlFor="site">Site ou portfólio</label>
          <input
            id="site"
            name="site"
            type="url"
            maxLength={300}
            placeholder="https://"
            defaultValue={links.site ?? ""}
          />
        </div>
      </ActionForm>
    </div>
  );
}
