import type { Metadata } from "next";
import Link from "next/link";
import { MATERIAL_LABELS, describeVariant } from "@/modules/catalog";
import { formatOrderNumber } from "@/modules/ordering";
import { previewPrintBatch, type BatchPlan } from "@/modules/production";
import { ActionForm } from "../../../../_components/action-form";
import { guardArea } from "../../../../_lib/guard";
import { assemblePrintBatchAction } from "../../../../_lib/production-actions";
import { SheetPreview } from "../sheet-preview";

export const metadata: Metadata = {
  title: "Prévia do lote | Paster Stick",
};

const percent = (v: number) => `${Math.round(v * 100)}%`;

export default async function BatchPreviewPage({
  searchParams,
}: PageProps<"/adm/producao/lotes/novo">) {
  const user = await guardArea("adm", "/adm/producao/lotes/novo");
  const raw = (await searchParams).item;
  const items = (Array.isArray(raw) ? raw : raw ? [raw] : []).slice(0, 100);

  let plan: BatchPlan | null = null;
  let problem: string | null = null;
  try {
    plan = await previewPrintBatch(user, items);
  } catch (error) {
    if (!(error instanceof Error) || error.name !== "ProductionError") {
      throw error;
    }
    problem = error.message;
  }

  if (!plan) {
    return (
      <div className="stack">
        <h1>Prévia do lote</h1>
        <p role="alert" className="form-error">
          {problem}
        </p>
        <p>
          <Link href="/adm/producao/lotes">Voltar às impressões pendentes</Link>
        </p>
      </div>
    );
  }

  const jobs = new Map(plan.jobs.map((j) => [j.id, j]));
  const pieces = plan.jobs.reduce((s, j) => s + j.quantity, 0);
  const material =
    MATERIAL_LABELS[plan.material as keyof typeof MATERIAL_LABELS] ??
    plan.material;
  const lastUsage = plan.usage[plan.usage.length - 1];
  const withItem = (id: string) =>
    `/adm/producao/lotes/novo?${new URLSearchParams([
      ...items.map((i) => ["item", i]),
      ["item", id],
    ])}`;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Prévia do lote</h1>
        <Link href="/adm/producao/lotes">Voltar às pendentes</Link>
      </div>
      <p>
        {material} · {plan.jobs.length}{" "}
        {plan.jobs.length === 1 ? "item" : "itens"} · {pieces}{" "}
        {pieces === 1 ? "adesivo" : "adesivos"} ·{" "}
        <strong>
          {plan.sheets.length}{" "}
          {plan.sheets.length === 1 ? "folha A4" : "folhas A4"}
        </strong>
      </p>

      <ul className="sheet-grid">
        {plan.sheets.map((sheet, i) => (
          <li key={i} className="stack">
            <SheetPreview
              sheet={sheet}
              margins={plan.margins}
              title={`Folha ${i + 1} de ${plan.sheets.length}`}
              round={(id) => jobs.get(id)?.format === "REDONDO"}
              outlines={plan.outlines[i]}
            />
            <p className="product-meta">
              Folha {i + 1}: {sheet.placements.length}{" "}
              {sheet.placements.length === 1 ? "peça" : "peças"}, aproveitamento{" "}
              {percent(plan.usage[i])}
            </p>
          </li>
        ))}
      </ul>

      <section className="stack" aria-labelledby="sobra">
        <h2 id="sobra" className="h3">
          Espaço na última folha
        </h2>
        <p>
          A última folha usa {percent(lastUsage)} da área útil.
          {plan.suggestions.length === 0
            ? " Nenhum outro item pendente deste material cabe nela."
            : " Estes itens pendentes do mesmo material cabem nela (cada um sozinho):"}
        </p>
        {plan.suggestions.length > 0 && (
          <ul className="stack">
            {plan.suggestions.slice(0, 10).map((job) => (
              <li key={job.id}>
                {formatOrderNumber(job.orderNumber)} {job.productName} ·{" "}
                {job.quantity} un. · {describeVariant(job)} ·{" "}
                <Link href={withItem(job.id)}>Incluir no lote</Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ActionForm action={assemblePrintBatchAction} submitLabel="Montar lote">
        {items.map((id) => (
          <input key={id} type="hidden" name="item" value={id} />
        ))}
        <p className="field-hint">
          Os itens saem da fila e passam a andar junto com o lote. O PDF de
          impressão e os arquivos de corte ficam prontos em instantes.
        </p>
      </ActionForm>
    </div>
  );
}
