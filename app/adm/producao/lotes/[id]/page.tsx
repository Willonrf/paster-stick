import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MATERIAL_LABELS, describeVariant } from "@/modules/catalog";
import { formatOrderNumber } from "@/modules/ordering";
import {
  BATCH_ACTIONS,
  BATCH_STATUS_LABELS,
  MEDIA_SETTINGS,
  STAGE_LABELS,
  getPrintBatch,
  nextBatchStatus,
} from "@/modules/production";
import { ConfirmForm } from "../../../../_components/confirm-form";
import { guardArea } from "../../../../_lib/guard";
import { advancePrintBatchAction } from "../../../../_lib/production-actions";
import { SheetPreview } from "../sheet-preview";
import { PrintBatchButton } from "./print-batch-button";

export const metadata: Metadata = {
  title: "Lote de impressão | Paster Stick",
};

/** O que a equipe faz antes de cada passo (texto da confirmação). */
const STEP_HINTS = {
  IMPRESSO:
    "Confira se as folhas saíram em tamanho real (régua de 50 mm). Os itens vão para Imprimindo.",
  LAMINADO: "As folhas foram laminadas. Os itens vão para Corte e acabamento.",
  CORTADO:
    "As peças foram cortadas na ScanNCut. Os itens vão para Conferência.",
  CONFERIDO:
    "Cada peça foi conferida com o mapa da folha. Os itens são concluídos e os pedidos completos ficam prontos para envio.",
} as const;

export default async function PrintBatchPage({
  params,
}: PageProps<"/adm/producao/lotes/[id]">) {
  const { id } = await params;
  const user = await guardArea("adm", `/adm/producao/lotes/${id}`);
  let data: Awaited<ReturnType<typeof getPrintBatch>>;
  try {
    data = await getPrintBatch(user, id);
  } catch (error) {
    if (error instanceof Error && error.name === "ProductionError") notFound();
    throw error;
  }
  const { batch, jobs } = data;
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const next = nextBatchStatus(batch.status);
  const material =
    MATERIAL_LABELS[batch.material as keyof typeof MATERIAL_LABELS] ??
    batch.material;
  const media = MEDIA_SETTINGS[batch.material];
  const files = `/adm/producao/lotes/${batch.id}/arquivos`;
  const total = batch.sheets.length;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Lote #{batch.number}</h1>
        <Link href="/adm/producao/lotes">Todos os lotes</Link>
      </div>
      <p>
        <span className="badge">{BATCH_STATUS_LABELS[batch.status]}</span>{" "}
        {material} · {total} {total === 1 ? "folha A4" : "folhas A4"}
      </p>

      <section className="card stack" aria-labelledby="arquivos">
        <h2 id="arquivos" className="h3">
          Arquivos
        </h2>
        {batch.filesAt ? (
          <>
            <div className="actions-row">
              <PrintBatchButton src={`${files}/impressao.pdf`} />
              <a className="btn btn-outline" href={`${files}/impressao.pdf`}>
                Baixar o PDF
              </a>
            </div>
            <p className="field-hint">
              No diálogo de impressão, confira “Tamanho real” ou escala 100%.
            </p>
            <ul className="stack">
              {batch.cutKeys.map((_, i) => (
                <li key={i}>
                  <a href={`${files}/corte-${i + 1}.svg`} download>
                    Arquivo de corte da folha {i + 1} (SVG)
                  </a>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p role="status">
            Gerando o PDF e os arquivos de corte. Recarregue a página em
            instantes.
          </p>
        )}
      </section>

      <section className="card stack" aria-labelledby="ficha">
        <h2 id="ficha" className="h3">
          Ficha do lote
        </h2>
        <dl className="details-list">
          <dt>Material</dt>
          <dd>{material}</dd>
          <dt>Folhas</dt>
          <dd>{total} A4</dd>
          {media && (
            <>
              <dt>Laminação</dt>
              <dd>{media.lamination}</dd>
              <dt>Impressora</dt>
              <dd>{media.printer}</dd>
              <dt>ScanNCut</dt>
              <dd>{media.cutter}</dd>
            </>
          )}
        </dl>
        {next && (
          <ConfirmForm
            action={advancePrintBatchAction}
            fields={{ batchId: batch.id, version: String(batch.version) }}
            submitLabel={BATCH_ACTIONS[next]}
            confirmTitle={`${BATCH_ACTIONS[next]}?`}
            confirmText={<p>{STEP_HINTS[next]}</p>}
          />
        )}
      </section>

      <section className="stack" aria-labelledby="folhas">
        <h2 id="folhas" className="h3">
          Mapa das folhas
        </h2>
        <ul className="sheet-grid">
          {batch.sheets.map((sheet, i) => (
            <li key={i} className="stack">
              <SheetPreview
                sheet={sheet}
                margins={data.batch.margins}
                title={`Folha ${i + 1} de ${total}`}
                round={(jobId) => byId.get(jobId)?.format === "REDONDO"}
                outlines={data.outlines[i]}
              />
              <div className="table-wrap">
                <table className="table">
                  <caption>Folha {i + 1}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Peça</th>
                      <th scope="col">Pedido</th>
                      <th scope="col">Adesivo</th>
                      <th scope="col">Etapa</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sheet.placements.map((p, k) => {
                      const job = byId.get(p.jobId);
                      return (
                        <tr key={`${p.jobId}:${p.unit}`}>
                          <td>{k + 1}</td>
                          <td>
                            {job ? (
                              <Link href={`/adm/pedidos/${job.orderId}`}>
                                {formatOrderNumber(job.orderNumber)}
                              </Link>
                            ) : (
                              "—"
                            )}
                          </td>
                          <td>
                            {job
                              ? `${job.productName} · ${describeVariant(job)} · ${p.unit}/${job.quantity}`
                              : "Saiu do lote (falha)"}
                          </td>
                          <td>
                            {!job
                              ? "Na fila"
                              : job.canceledAt
                                ? "Pedido cancelado"
                                : STAGE_LABELS[job.stage]}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
