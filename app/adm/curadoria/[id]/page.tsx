import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  PRODUCT_STATUS_LABELS,
  getProductByArtwork,
  isSize,
  variantDimensions,
} from "@/modules/catalog";
import {
  ARTWORK_STATUS_LABELS,
  REJECTION_REASONS,
  REVIEW_CHECKLIST,
  getArtworkForReview,
} from "@/modules/curation";
import { formatBRL } from "@/shared/money";
import {
  BLEED_MM,
  FORMAT_LABELS,
  masterArtwork,
} from "@/shared/sticker-format";
import { ConfirmForm } from "../../../_components/confirm-form";
import {
  approveArtworkAction,
  rejectArtworkAction,
  requestChangesAction,
  startReviewAction,
} from "../../../_lib/curation-actions";
import { guardRoles } from "../../../_lib/guard";
import { variantField } from "../../../_lib/product-form";
import { variantOptions } from "../../catalogo/options";

export const metadata: Metadata = { title: "Revisar arte | Paster Stick" };

const DONE = {
  revisao: "Revisão iniciada. O artista foi avisado por e-mail.",
  aprovada:
    "Arte aprovada com as variantes e os preços. O artista foi avisado.",
  ajustes: "Ajustes pedidos. O artista recebeu o comentário por e-mail.",
  rejeitada: "Arte rejeitada. O artista recebeu o motivo por e-mail.",
} as const;

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

const bytes = (size: number) =>
  size >= 1024 * 1024
    ? `${(size / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`
    : `${Math.ceil(size / 1024)} KB`;

export default async function ReviewArtworkPage({
  params,
  searchParams,
}: PageProps<"/adm/curadoria/[id]">) {
  const { id } = await params;
  // Repetido do layout: a página renderiza em paralelo com ele
  const user = await guardRoles("adm", ["ADMIN"], `/adm/curadoria/${id}`);
  const artwork = await getArtworkForReview(user, id);
  if (!artwork) notFound();
  const { feito } = await searchParams;
  const done =
    typeof feito === "string" && Object.hasOwn(DONE, feito)
      ? DONE[feito as keyof typeof DONE]
      : null;
  const latest = artwork.files.at(-1)!;
  const master = masterArtwork(artwork.format);
  const fields = { artworkId: artwork.id, version: String(artwork.version) };
  const { sizes, materials } = variantOptions;
  const status = artwork.status;
  const reviewing = status === "EM_REVISAO";
  const canReject = reviewing || status === "AJUSTES_SOLICITADOS";
  const product = artwork.approval
    ? await getProductByArtwork(artwork.id)
    : null;

  return (
    <div className="stack">
      <p>
        <Link href="/adm/curadoria">← Curadoria</Link>
      </p>
      {done && (
        <p className="alert" role="status">
          {done}
        </p>
      )}
      <div className="page-head">
        <div>
          <h1>{artwork.title}</h1>
          <p className="muted">
            {artwork.artistName} · {artwork.artistEmail}
          </p>
        </div>
        <span className={`status status-arte-${status.toLowerCase()}`}>
          {ARTWORK_STATUS_LABELS[status]}
        </span>
      </div>

      <div className="artwork-detail">
        <figure className="card artwork-preview">
          {artwork.showcaseUrl ? (
            // Vitrine gerada do enquadramento: como a loja vai mostrar
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={artwork.showcaseUrl}
              alt={`Arte “${artwork.title}”, como aparece na loja`}
              width={1200}
              height={Math.round(1200 / (master.px.width / master.px.height))}
            />
          ) : artwork.previewUrl ? (
            // URL assinada de 5 minutos, servida fora do domínio (R2)
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={artwork.previewUrl}
              alt={`Arte “${artwork.title}”`}
              width={latest.width ?? master.px.width}
              height={latest.height ?? master.px.height}
            />
          ) : (
            <a href={latest.url}>Baixar o PDF enviado</a>
          )}
          <figcaption className="product-meta">
            {FORMAT_LABELS[artwork.format]} · {latest.kind} ·{" "}
            {bytes(latest.size)}
            {latest.width && ` · ${latest.width} × ${latest.height} px`}
          </figcaption>
        </figure>
        <div className="stack">
          {artwork.description && <p>{artwork.description}</p>}
          <section className="card stack" aria-labelledby="arquivo">
            <h2 id="arquivo" className="h3">
              Arquivo de impressão
            </h2>
            <p>
              Arte-mestre esperada: {master.px.width} × {master.px.height} px
              (300 dpi, com {BLEED_MM} mm de sangria por lado) para{" "}
              {variantDimensions(artwork.format, "12x12")}. O envio já foi
              conferido na proporção e na resolução; confira se a sangria cobre
              o corte.
            </p>
            {artwork.printUrl ? (
              <p>
                <a href={artwork.printUrl}>Baixar o arquivo de impressão</a>{" "}
                (recorte do enquadramento em 300 dpi, com a sangria).
                {artwork.cutUrl && (
                  <>
                    {" "}
                    <a href={artwork.cutUrl}>Baixar o arquivo de corte</a> (SVG
                    em mm, mesma origem da impressão).
                  </>
                )}
              </p>
            ) : (
              <p className="product-meta">
                O arquivo de impressão e a imagem de vitrine estão sendo
                gerados; recarregue em instantes.
              </p>
            )}
            <ul className="artwork-history">
              {artwork.files.map((f) => (
                <li key={f.number}>
                  <a href={f.url}>Versão {f.number}</a> · {f.kind} ·{" "}
                  {bytes(f.size)}
                  {f.width && ` · ${f.width} × ${f.height} px`} ·{" "}
                  {dateTime.format(f.submittedAt)}
                  <span className="product-meta">
                    {" "}
                    · licença {f.licenseVersion}, autoria humana declarada
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card stack" aria-labelledby="historico">
            <h2 id="historico" className="h3">
              Histórico
            </h2>
            <ol className="artwork-history">
              {artwork.history.map((h) => (
                <li key={`${h.to}-${h.at.toISOString()}`}>
                  <strong>{ARTWORK_STATUS_LABELS[h.to]}</strong>{" "}
                  <span className="product-meta">{dateTime.format(h.at)}</span>
                  {h.comment && <p className="artwork-comment">{h.comment}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>

      {status === "ENVIADA" && (
        <section className="card stack narrow" aria-labelledby="iniciar">
          <h2 id="iniciar" className="h3">
            Revisão
          </h2>
          <p>Assuma a revisão para aprovar, pedir ajustes ou rejeitar.</p>
          <ConfirmForm
            action={startReviewAction}
            fields={fields}
            submitLabel="Iniciar revisão"
            confirmTitle="Iniciar a revisão?"
            confirmText={
              <p>O artista é avisado de que a arte está em revisão.</p>
            }
          />
        </section>
      )}

      {reviewing && (
        <section className="card stack" aria-labelledby="aprovar">
          <h2 id="aprovar" className="h3">
            Aprovar
          </h2>
          <ConfirmForm
            action={approveArtworkAction}
            fields={fields}
            submitLabel="Aprovar arte"
            confirmTitle="Aprovar a arte?"
            confirmText={
              <p>
                A arte vira um produto em rascunho com as variantes e os preços
                preenchidos. O artista é avisado.
              </p>
            }
          >
            <fieldset className="variants">
              <legend>Checklist da curadoria</legend>
              {REVIEW_CHECKLIST.map((item) => (
                <label key={item.id} className="check">
                  <input type="checkbox" name={`checklist_${item.id}`} />
                  {item.label}
                </label>
              ))}
            </fieldset>
            <fieldset className="variants">
              <legend>Variantes e preços</legend>
              <p className="field-hint">
                Preencha o preço (R$) das combinações que serão vendidas; deixe
                vazio o que não entra na loja.
              </p>
              <div className="table-wrap">
                <table className="table variant-grid">
                  <thead>
                    <tr>
                      <th scope="col">Medidas</th>
                      {materials.map((m) => (
                        <th key={m.value} scope="col">
                          {m.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {sizes.map(({ value: size }) => {
                      const label = variantDimensions(artwork.format, size);
                      return (
                        <tr key={size}>
                          <th scope="row">{label}</th>
                          {materials.map(({ value: material, label: m }) => (
                            <td key={material}>
                              <div className="variant-cell">
                                <input
                                  name={variantField("preco", size, material)}
                                  inputMode="decimal"
                                  placeholder="—"
                                  aria-label={`Preço ${label}, ${m}`}
                                />
                              </div>
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </fieldset>
          </ConfirmForm>
        </section>
      )}

      {reviewing && (
        <section className="card stack narrow" aria-labelledby="ajustes">
          <h2 id="ajustes" className="h3">
            Pedir ajustes
          </h2>
          <ConfirmForm
            action={requestChangesAction}
            fields={fields}
            submitLabel="Pedir ajustes"
            confirmTitle="Pedir ajustes ao artista?"
            confirmText={
              <p>
                O artista recebe o comentário por e-mail e pode reenviar a arte.
              </p>
            }
          >
            <div className="field">
              <label htmlFor="ajustes-comentario">O que precisa mudar</label>
              <textarea
                id="ajustes-comentario"
                name="comentario"
                rows={3}
                minLength={3}
                maxLength={1000}
                required
              />
            </div>
          </ConfirmForm>
        </section>
      )}

      {canReject && (
        <section className="card stack narrow" aria-labelledby="rejeitar">
          <h2 id="rejeitar" className="h3">
            Rejeitar
          </h2>
          <ConfirmForm
            action={rejectArtworkAction}
            fields={fields}
            submitLabel="Rejeitar arte"
            confirmTitle="Rejeitar a arte?"
            confirmText={
              <p>
                A rejeição é definitiva: a arte não pode ser reenviada. O
                artista recebe o motivo por e-mail.
              </p>
            }
          >
            <div className="field">
              <label htmlFor="motivo">Motivo</label>
              <select id="motivo" name="motivo" required defaultValue="">
                <option value="" disabled>
                  Escolha o motivo
                </option>
                {Object.entries(REJECTION_REASONS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="rejeitar-comentario">Explicação ao artista</label>
              <textarea
                id="rejeitar-comentario"
                name="comentario"
                rows={3}
                minLength={3}
                maxLength={900}
                required
              />
            </div>
          </ConfirmForm>
        </section>
      )}

      {artwork.approval && (
        <section className="card stack narrow" aria-labelledby="aprovacao">
          <h2 id="aprovacao" className="h3">
            Variantes aprovadas
          </h2>
          {product ? (
            <p>
              Produto no catálogo ({PRODUCT_STATUS_LABELS[product.status]}
              ):{" "}
              <Link href={`/adm/catalogo/${product.id}`}>
                editar e publicar
              </Link>
            </p>
          ) : (
            <p className="field-hint">
              O produto em rascunho está sendo criado. Atualize a página em
              instantes.
            </p>
          )}
          <ul className="artwork-history">
            {artwork.approval.variants.map((v) => (
              <li key={`${v.size}-${v.material}`}>
                {isSize(v.size)
                  ? variantDimensions(artwork.format, v.size)
                  : v.size}{" "}
                ·{" "}
                {materials.find((m) => m.value === v.material)?.label ??
                  v.material}{" "}
                · {formatBRL(v.priceCents)}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
