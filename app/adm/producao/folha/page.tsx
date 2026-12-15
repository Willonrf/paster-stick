import type { Metadata } from "next";
import Link from "next/link";
import {
  DEFAULT_SHEET_MARGINS,
  SHEET,
  SHEET_LIMITS,
  SHEET_MARGIN_LABELS,
  getSheetMargins,
  sheetArea,
  sheetCapacity,
  type SheetMargins,
} from "@/modules/production";
import { ActionForm } from "../../../_components/action-form";
import { guardArea } from "../../../_lib/guard";
import { updateSheetMarginsAction } from "../../../_lib/production-actions";

export const metadata: Metadata = {
  title: "Folha de impressão | Paster Stick",
};

const FIELDS: (keyof SheetMargins)[] = [
  "top",
  "right",
  "bottom",
  "left",
  "gap",
];
const mm = (v: number) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

export default async function SheetSettingsPage() {
  const user = await guardArea("adm", "/adm/producao/folha");
  const margins = await getSheetMargins(user);
  const area = sheetArea(margins);
  const capacity = sheetCapacity(margins);
  return (
    <div className="stack">
      <div className="page-head">
        <h1>Folha de impressão</h1>
        <Link href="/adm/producao/lotes">Lotes de impressão</Link>
      </div>
      <p className="product-meta">
        Área útil da A4 onde o montador de lotes distribui os adesivos. Ajuste
        com os números medidos na{" "}
        <Link href="/adm/producao/calibracao">folha de calibração</Link>. Vale
        para os próximos lotes; os já montados ficam como estão.
      </p>
      <div className="sheet-settings">
        <section className="card stack" aria-labelledby="margins-title">
          <h2 id="margins-title" className="h3">
            Margens (mm)
          </h2>
          <ActionForm
            action={updateSheetMarginsAction}
            submitLabel="Salvar folha"
            variant="outline"
          >
            {FIELDS.map((key) => {
              const { min, max } = SHEET_LIMITS[key];
              return (
                <div className="field" key={key}>
                  <label htmlFor={key}>{SHEET_MARGIN_LABELS[key]}</label>
                  <input
                    id={key}
                    name={key}
                    inputMode="decimal"
                    required
                    defaultValue={mm(margins[key])}
                    aria-describedby={`${key}-hint`}
                  />
                  <p className="field-hint" id={`${key}-hint`}>
                    De {min} a {max} mm. Padrão:{" "}
                    {mm(DEFAULT_SHEET_MARGINS[key])}.
                  </p>
                </div>
              );
            })}
          </ActionForm>
        </section>
        <section className="card stack" aria-labelledby="area-title">
          <h2 id="area-title" className="h3">
            Área útil: {mm(area.width)} × {mm(area.height)} mm
          </h2>
          <svg
            className="sheet-preview"
            viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
            role="img"
            aria-label={`Folha A4 com a área útil de ${mm(area.width)} por ${mm(area.height)} mm`}
          >
            <rect
              width={SHEET.width}
              height={SHEET.height}
              className="sheet-paper"
            />
            <rect
              x={margins.left}
              y={margins.top}
              width={area.width}
              height={area.height}
              className="sheet-area"
            />
          </svg>
          <table className="table">
            <caption>Adesivos quadrados por folha</caption>
            <thead>
              <tr>
                <th scope="col">Tamanho</th>
                <th scope="col">Por folha</th>
              </tr>
            </thead>
            <tbody>
              {capacity.map((c) => (
                <tr key={c.sizeCm}>
                  <td>{c.sizeCm} cm</td>
                  <td>{c.perSheet}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  );
}
