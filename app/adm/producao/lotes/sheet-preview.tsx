import { SHEET, type BatchSheet } from "@/modules/production";

/**
 * Desenho da folha A4 com as peças numeradas (prévia e mapa do lote). O
 * número de cada peça é a posição no mapa da folha.
 */
export function SheetPreview({
  sheet,
  title,
  round,
  outlines,
}: {
  sheet: BatchSheet;
  title: string;
  /** Itens de formato redondo (desenhados como círculo). */
  round: (jobId: string) => boolean;
  /** Linha de corte de cada peça de contorno, na ordem das peças. */
  outlines?: (string | null)[];
}) {
  return (
    <svg
      className="sheet-preview"
      viewBox={`0 0 ${SHEET.width} ${SHEET.height}`}
      role="img"
      aria-label={title}
    >
      <rect width={SHEET.width} height={SHEET.height} className="sheet-paper" />
      <rect
        x={SHEET.left}
        y={SHEET.top}
        width={SHEET.width - SHEET.left - SHEET.right}
        height={SHEET.height - SHEET.top - SHEET.bottom}
        className="sheet-area"
      />
      {sheet.placements.map((p, i) => (
        <g key={`${p.jobId}:${p.unit}`}>
          {outlines?.[i] ? (
            <path d={outlines[i]!} className="sheet-piece" />
          ) : round(p.jobId) ? (
            <circle
              cx={p.x + p.width / 2}
              cy={p.y + p.height / 2}
              r={Math.min(p.width, p.height) / 2}
              className="sheet-piece"
            />
          ) : (
            <rect
              x={p.x}
              y={p.y}
              width={p.width}
              height={p.height}
              rx={1}
              className="sheet-piece"
            />
          )}
          <text
            x={p.x + p.width / 2}
            y={p.y + p.height / 2}
            className="sheet-label"
          >
            {i + 1}
          </text>
        </g>
      ))}
    </svg>
  );
}
