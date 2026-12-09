import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { canSubmitArtwork } from "@/modules/creator";
import {
  ARTWORK_LICENSE,
  ARTWORK_LICENSE_VERSION,
  HUMAN_AUTHORSHIP_DECLARATION,
} from "@/modules/curation";
import { guardArea } from "../../../_lib/guard";
import { ArtworkForm } from "../artwork-form";
import { formatOptions } from "../options";

export const metadata: Metadata = { title: "Enviar arte | Paster Stick" };

export default async function NewArtworkPage() {
  const user = await guardArea("creatorzone", "/creatorzone/artes/nova");
  if (!(await canSubmitArtwork(user))) redirect("/creatorzone/cadastro");

  return (
    <div className="stack narrow">
      <p>
        <Link href="/creatorzone/artes">← Minhas artes</Link>
      </p>
      <h1>Enviar arte</h1>
      <p className="lead">
        Arte feita por você. Escolha o arquivo e enquadre a arte na moldura do
        formato: o editor mostra a linha de corte, a sangria e a resolução. A
        curadoria responde por e-mail.
      </p>
      <ArtworkForm
        formats={formatOptions}
        license={ARTWORK_LICENSE}
        licenseVersion={ARTWORK_LICENSE_VERSION}
        declaration={HUMAN_AUTHORSHIP_DECLARATION}
      />
    </div>
  );
}
