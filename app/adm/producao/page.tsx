import type { Metadata } from "next";
import Link from "next/link";
import {
  MATERIALS,
  MATERIAL_LABELS,
  SIZES,
  SIZE_LABELS,
  describeVariant,
} from "@/modules/catalog";
import { formatOrderNumber } from "@/modules/ordering";
import {
  CAN_FAIL,
  STAGE_LABELS,
  getBatchNumbers,
  getProductionBoard,
  nextStage,
  parseBoardFilters,
} from "@/modules/production";
import { ActionForm } from "../../_components/action-form";
import { InlineAction } from "../../_components/inline-action";
import { guardArea } from "../../_lib/guard";
import {
  advancePrintJobAction,
  failPrintJobAction,
} from "../../_lib/production-actions";

export const metadata: Metadata = { title: "Produção | Paster Stick" };

export default async function ProductionBoardPage({
  searchParams,
}: PageProps<"/adm/producao">) {
  const user = await guardArea("adm", "/adm/producao");
  const filters = parseBoardFilters(await searchParams);
  const columns = await getProductionBoard(user, filters);
  const batchIds = [
    ...new Set(
      columns.flatMap((c) =>
        c.jobs.map((j) => j.batchId).filter((b): b is string => !!b),
      ),
    ),
  ];
  const batchNumbers = await getBatchNumbers(user, batchIds);
  const filtered = filters.material || filters.size;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Produção</h1>
        <div className="actions-row">
          <Link href="/adm/producao/lotes" className="btn btn-primary btn-sm">
            Lotes de impressão
          </Link>
          <Link href="/adm/producao/calibracao">Folha de calibração</Link>
        </div>
      </div>
      <form className="filter-bar" action="/adm/producao">
        <div className="field">
          <label htmlFor="material">Material</label>
          <select
            id="material"
            name="material"
            defaultValue={filters.material ?? ""}
          >
            <option value="">Todos</option>
            {MATERIALS.map((m) => (
              <option key={m} value={m}>
                {MATERIAL_LABELS[m]}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="tamanho">Tamanho</label>
          <select id="tamanho" name="tamanho" defaultValue={filters.size ?? ""}>
            <option value="">Todos</option>
            {SIZES.map((s) => (
              <option key={s} value={s}>
                {SIZE_LABELS[s]}
              </option>
            ))}
          </select>
        </div>
        <button className="btn btn-outline btn-sm">Filtrar</button>
        {filtered && (
          <Link href="/adm/producao" className="btn-link">
            Limpar filtros
          </Link>
        )}
      </form>
      <p className="field-hint">
        Filtre por material e tamanho para imprimir em lote. Os mais antigos
        aparecem primeiro; concluídos ficam visíveis por 24 horas.
      </p>
      <div className="kanban">
        {columns.map((column) => {
          const next = nextStage(column.stage);
          return (
            <section
              key={column.stage}
              className="kanban-column"
              aria-labelledby={`col-${column.stage}`}
            >
              <h2 id={`col-${column.stage}`} className="h3">
                {STAGE_LABELS[column.stage]}{" "}
                <span className="count">{column.jobs.length}</span>
              </h2>
              {column.jobs.length === 0 ? (
                <p className="product-meta">Nenhum item.</p>
              ) : (
                <ul className="kanban-cards">
                  {column.jobs.map((job) => {
                    const label = `${formatOrderNumber(job.orderNumber)} ${job.productName}`;
                    const fields = {
                      jobId: job.id,
                      version: String(job.version),
                    };
                    return (
                      <li key={job.id} className="kanban-card">
                        <p>
                          <Link href={`/adm/pedidos/${job.orderId}`}>
                            {formatOrderNumber(job.orderNumber)}
                          </Link>{" "}
                          <strong>{job.productName}</strong>
                        </p>
                        <p className="product-meta">
                          {job.quantity} un. · {describeVariant(job)}
                        </p>
                        {job.failureCount > 0 && (
                          <p className="kanban-failure">
                            {job.failureCount === 1
                              ? "1 reimpressão"
                              : `${job.failureCount} reimpressões`}
                            {job.lastFailureReason &&
                              `: ${job.lastFailureReason}`}
                          </p>
                        )}
                        {job.batchId && (
                          <p className="product-meta">
                            No{" "}
                            <Link href={`/adm/producao/lotes/${job.batchId}`}>
                              lote #{batchNumbers.get(job.batchId)}
                            </Link>
                            : anda junto com o lote.
                          </p>
                        )}
                        {next && !job.batchId && (
                          <InlineAction
                            action={advancePrintJobAction}
                            fields={{ ...fields, to: next }}
                            label={`Mover para ${STAGE_LABELS[next]}`}
                            accessibleLabel={`Mover para ${STAGE_LABELS[next]}: ${label}`}
                          />
                        )}
                        {CAN_FAIL.includes(job.stage) && (
                          <details className="kanban-fail">
                            <summary>Registrar falha</summary>
                            <ActionForm
                              action={failPrintJobAction}
                              submitLabel="Voltar para a fila"
                              variant="outline"
                            >
                              <input
                                type="hidden"
                                name="jobId"
                                value={job.id}
                              />
                              <input
                                type="hidden"
                                name="version"
                                value={job.version}
                              />
                              <div className="field">
                                <label htmlFor={`reason-${job.id}`}>
                                  Motivo da falha
                                </label>
                                <textarea
                                  id={`reason-${job.id}`}
                                  name="reason"
                                  rows={2}
                                  required
                                  minLength={3}
                                  maxLength={300}
                                />
                              </div>
                            </ActionForm>
                          </details>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
