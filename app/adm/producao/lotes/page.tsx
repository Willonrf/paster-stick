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
  BATCH_STATUS_LABELS,
  PRINT_BLOCKER_LABELS,
  listPendingPrints,
  listPrintBatches,
  parseBoardFilters,
} from "@/modules/production";
import { guardArea } from "../../../_lib/guard";

export const metadata: Metadata = {
  title: "Lotes de impressão | Paster Stick",
};

const materialLabel = (m: string) =>
  MATERIAL_LABELS[m as keyof typeof MATERIAL_LABELS] ?? m;

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function PrintBatchesPage({
  searchParams,
}: PageProps<"/adm/producao/lotes">) {
  const user = await guardArea("adm", "/adm/producao/lotes");
  const filters = parseBoardFilters(await searchParams);
  const [pending, batches] = await Promise.all([
    listPendingPrints(user, filters),
    listPrintBatches(user),
  ]);
  const filtered = filters.material || filters.size;

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Lotes de impressão</h1>
        <div className="actions-row">
          <Link href="/adm/producao">Quadro de produção</Link>
          {user.roles.includes("ADMIN") && (
            <Link href="/adm/producao/folha">Folha de impressão</Link>
          )}
        </div>
      </div>

      <section className="stack" aria-labelledby="montar">
        <h2 id="montar">Montar lote</h2>
        <p className="field-hint">
          Marque as impressões pendentes de um mesmo material e veja a prévia
          das folhas A4: o sistema distribui as peças com o menor desperdício de
          papel. Os itens mais antigos aparecem primeiro.
        </p>
        <form className="filter-bar" action="/adm/producao/lotes">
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
            <select
              id="tamanho"
              name="tamanho"
              defaultValue={filters.size ?? ""}
            >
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
            <Link href="/adm/producao/lotes" className="btn-link">
              Limpar filtros
            </Link>
          )}
        </form>

        {pending.length === 0 ? (
          <p className="product-meta">Nenhuma impressão pendente.</p>
        ) : (
          <form action="/adm/producao/lotes/novo" className="stack">
            <fieldset className="batch-checklist">
              <legend>Impressões pendentes</legend>
              <ul>
                {pending.map(({ job, blocker }) => (
                  <li key={job.id}>
                    <input
                      type="checkbox"
                      id={`item-${job.id}`}
                      name="item"
                      value={job.id}
                      disabled={!!blocker}
                      aria-describedby={
                        blocker ? `blocker-${job.id}` : undefined
                      }
                    />
                    <label htmlFor={`item-${job.id}`}>
                      {formatOrderNumber(job.orderNumber)}{" "}
                      <strong>{job.productName}</strong>
                      <span className="product-meta">
                        {" "}
                        · {job.quantity} un. · {describeVariant(job)}
                      </span>
                    </label>
                    {blocker && (
                      <p id={`blocker-${job.id}`} className="field-hint">
                        {PRINT_BLOCKER_LABELS[blocker]}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </fieldset>
            <div>
              <button className="btn btn-primary">Ver prévia do lote</button>
            </div>
          </form>
        )}
      </section>

      <section className="stack" aria-labelledby="recentes">
        <h2 id="recentes">Lotes recentes</h2>
        {batches.length === 0 ? (
          <p className="product-meta">Nenhum lote montado ainda.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Lote</th>
                  <th scope="col">Material</th>
                  <th scope="col">Folhas</th>
                  <th scope="col">Status</th>
                  <th scope="col">Montado em</th>
                </tr>
              </thead>
              <tbody>
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <Link href={`/adm/producao/lotes/${b.id}`}>
                        Lote #{b.number}
                      </Link>
                    </td>
                    <td>{materialLabel(b.material)}</td>
                    <td>{b.sheets.length}</td>
                    <td>{BATCH_STATUS_LABELS[b.status]}</td>
                    <td>{dateTime.format(b.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
