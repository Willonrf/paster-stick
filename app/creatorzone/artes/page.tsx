import type { Metadata } from "next";
import Link from "next/link";
import { canSubmitArtwork } from "@/modules/creator";
import { ARTWORK_STATUS_LABELS, listMyArtworks } from "@/modules/curation";
import { FORMAT_LABELS } from "@/shared/sticker-format";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = { title: "Minhas artes | Paster Stick" };

const date = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function MyArtworksPage() {
  const user = await guardArea("creatorzone", "/creatorzone/artes");
  const [artworks, ready] = await Promise.all([
    listMyArtworks(user),
    canSubmitArtwork(user),
  ]);

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Minhas artes</h1>
        {ready && (
          <Link href="/creatorzone/artes/nova" className="btn btn-cta">
            Enviar arte
          </Link>
        )}
      </div>
      {!ready && (
        <p className="alert" role="status">
          Para enviar artes,{" "}
          <Link href="/creatorzone/cadastro">
            complete o cadastro e aceite o termo de parceria
          </Link>
          .
        </p>
      )}
      {artworks.length === 0 ? (
        <p className="lead">
          Nenhuma arte enviada ainda. Cada arte passa pela curadoria antes de
          virar adesivo na loja.
        </p>
      ) : (
        <ul className="artwork-list" aria-label="Artes enviadas">
          {artworks.map((a) => (
            <li key={a.id} className="card">
              <div className="artwork-row">
                <h2 className="h3">
                  <Link href={`/creatorzone/artes/${a.id}`}>{a.title}</Link>
                </h2>
                <span
                  className={`status status-arte-${a.status.toLowerCase()}`}
                >
                  {ARTWORK_STATUS_LABELS[a.status]}
                </span>
              </div>
              <p className="product-meta">
                {FORMAT_LABELS[a.format]}
                {a.submittedAt && ` · enviada em ${date.format(a.submittedAt)}`}
                {a.submissions > 1 && ` · versão ${a.submissions}`}
              </p>
              {a.lastComment && (
                <p className="artwork-comment">
                  <strong>Curadoria:</strong> {a.lastComment}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
