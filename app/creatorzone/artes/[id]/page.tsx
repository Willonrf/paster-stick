import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getProductByArtwork } from "@/modules/catalog";
import {
  ARTWORK_LICENSE,
  ARTWORK_LICENSE_VERSION,
  ARTWORK_STATUS_LABELS,
  HUMAN_AUTHORSHIP_DECLARATION,
  getMyArtwork,
  type MyArtwork,
} from "@/modules/curation";
import { FORMAT_LABELS, masterArtwork } from "@/shared/sticker-format";
import { guardArea } from "../../../_lib/guard";
import { ArtworkForm } from "../artwork-form";
import { formatHint } from "../options";

export const metadata: Metadata = { title: "Minha arte | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const bytes = (size: number) =>
  size >= 1024 * 1024
    ? `${(size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`
    : `${Math.ceil(size / 1024)} KB`;

export default async function MyArtworkPage({
  params,
  searchParams,
}: PageProps<"/creatorzone/artes/[id]">) {
  const { id } = await params;
  const user = await guardArea("creatorzone", `/creatorzone/artes/${id}`);
  let artwork: MyArtwork;
  try {
    artwork = await getMyArtwork(user, id);
  } catch (error) {
    if (error instanceof Error && error.name === "CurationError") notFound();
    throw error;
  }
  const query = await searchParams;
  const latest = artwork.files.at(-1)!;
  const master = masterArtwork(artwork.format);
  const product =
    artwork.status === "PUBLICADA"
      ? await getProductByArtwork(artwork.id)
      : null;

  return (
    <div className="stack">
      <p>
        <Link href="/creatorzone/artes">← Minhas artes</Link>
      </p>
      {(query.enviada || query.reenviada) && (
        <p className="alert" role="status">
          {query.enviada ? "Arte enviada" : "Nova versão enviada"} para a
          curadoria. Avisamos por e-mail a cada etapa.
        </p>
      )}
      <div className="page-head">
        <h1>{artwork.title}</h1>
        <span className={`status status-arte-${artwork.status.toLowerCase()}`}>
          {ARTWORK_STATUS_LABELS[artwork.status]}
        </span>
      </div>
      <div className="artwork-detail">
        <figure className="card artwork-preview">
          {latest.kind === "PDF" ? (
            <a href={artwork.fileUrl}>Baixar o PDF enviado</a>
          ) : (
            // URL assinada de 5 minutos, servida fora do domínio (R2)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={artwork.fileUrl}
              alt={`Arte “${artwork.title}”`}
              // Proporção reservada antes de carregar (sem deslocar a tela)
              width={latest.width ?? master.px.width}
              height={latest.height ?? master.px.height}
            />
          )}
          <figcaption className="product-meta">
            {FORMAT_LABELS[artwork.format]} · {latest.kind} ·{" "}
            {bytes(latest.size)}
            {latest.width && ` · ${latest.width} × ${latest.height} px`}
          </figcaption>
        </figure>
        <div className="stack">
          {product?.status === "PUBLICADO" && (
            <p className="alert" role="status">
              Sua arte está à venda.{" "}
              <Link href={`/clientzone/produtos/${product.slug}`}>
                Ver na loja
              </Link>
            </p>
          )}
          {artwork.description && <p>{artwork.description}</p>}
          <section className="card stack" aria-labelledby="historico">
            <h2 id="historico" className="h3">
              Histórico
            </h2>
            <ol className="artwork-history">
              {artwork.history.map((h) => (
                <li key={`${h.to}-${h.at.toISOString()}`}>
                  <strong>{ARTWORK_STATUS_LABELS[h.to]}</strong>{" "}
                  <span className="product-meta">{dateTime.format(h.at)}</span>
                  {h.comment && (
                    <p className="artwork-comment">
                      <strong>Curadoria:</strong> {h.comment}
                    </p>
                  )}
                </li>
              ))}
            </ol>
          </section>
          <section className="card stack" aria-labelledby="envios">
            <h2 id="envios" className="h3">
              Envios
            </h2>
            <ul className="artwork-history">
              {artwork.files.map((f) => (
                <li key={f.number}>
                  Versão {f.number} · {f.kind} ·{" "}
                  {dateTime.format(f.submittedAt)}
                  <span className="product-meta">
                    {" "}
                    · licença {f.licenseVersion}, autoria humana declarada
                  </span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      {artwork.status === "AJUSTES_SOLICITADOS" && (
        <section className="card stack narrow" aria-labelledby="reenvio">
          <h2 id="reenvio" className="h3">
            Reenviar com os ajustes
          </h2>
          <ArtworkForm
            formats={[]}
            license={ARTWORK_LICENSE}
            licenseVersion={ARTWORK_LICENSE_VERSION}
            declaration={HUMAN_AUTHORSHIP_DECLARATION}
            resubmit={{
              artworkId: artwork.id,
              version: artwork.version,
              formatHint: formatHint(artwork.format),
            }}
          />
        </section>
      )}
    </div>
  );
}
