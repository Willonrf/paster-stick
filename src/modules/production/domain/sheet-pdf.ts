import { MARK_INSET_MM, MARK_SIZE } from "./calibration";
import { SHEET, type BatchSheet } from "./batch";

/**
 * Conteúdo (operadores PDF) de uma folha do lote, em tamanho real: as artes
 * nas posições da montagem, as marcas de registro da ScanNCut, o cabeçalho
 * e uma régua de 50 mm para conferir a escala. Puro: as imagens entram pelo
 * nome do XObject.
 */

const PT = 72 / 25.4;
const f = (v: number) => Number(v.toFixed(3)).toString();
/** mm (origem em cima) → pontos (origem embaixo). */
const px = (mm: number) => f(mm * PT);
const py = (mm: number) => f((SHEET.height - mm) * PT);

/** Texto PDF (WinAnsi ≈ Latin-1): escapa parênteses, barra e acentos. */
export function pdfText(text: string) {
  let out = "";
  for (const ch of text) {
    const code = ch.codePointAt(0)!;
    if (ch === "(" || ch === ")" || ch === "\\") out += `\\${ch}`;
    else if (code >= 32 && code < 127) out += ch;
    else if (code === 0xb7 || (code >= 0xa0 && code <= 0xff)) {
      out += `\\${code.toString(8).padStart(3, "0")}`;
    } else out += "?";
  }
  return `(${out})`;
}

function marks() {
  const i = MARK_INSET_MM;
  const right = SHEET.width - i;
  const bottom = SHEET.height - i;
  const l = 10;
  const line = (pts: [number, number][]) =>
    `${pts.map(([x, y], k) => `${px(x)} ${py(y)} ${k ? "l" : "m"}`).join(" ")} S`;
  return [
    "0 g 0 G",
    `${px(i)} ${py(i + MARK_SIZE)} ${px(MARK_SIZE)} ${f(MARK_SIZE * PT)} re f`,
    `${f(0.8 * PT)} w`,
    line([
      [right - l, i],
      [right, i],
      [right, i + l],
    ]),
    line([
      [i, bottom - l],
      [i, bottom],
      [i + l, bottom],
    ]),
    line([
      [right - l, bottom],
      [right, bottom],
      [right, bottom - l],
    ]),
  ].join("\n");
}

function ruler(x: number, y: number) {
  const ticks: string[] = [
    `${f(0.15 * PT)} w`,
    `${px(x)} ${py(y)} m ${px(x + 50)} ${py(y)} l S`,
  ];
  for (let mm = 0; mm <= 50; mm++) {
    const h = mm % 10 === 0 ? 3 : mm % 5 === 0 ? 2 : 1;
    ticks.push(`${px(x + mm)} ${py(y)} m ${px(x + mm)} ${py(y - h)} l S`);
  }
  ticks.push(
    `BT /F1 6 Tf ${px(x + 53)} ${py(y + 0.5)} Td ${pdfText("50 mm: confira com uma régua")} Tj ET`,
  );
  return ticks.join("\n");
}

export function sheetPdfContent(
  sheet: BatchSheet,
  imageName: (jobId: string) => string | null,
  header: string,
) {
  const art = sheet.placements.flatMap((p) => {
    const name = imageName(p.jobId);
    if (!name) return [];
    const X = px(p.x);
    const Y = f((SHEET.height - p.y - p.height) * PT);
    const W = f(p.width * PT);
    const H = f(p.height * PT);
    // Girada no sentido horário: a largura da imagem desce pela altura
    const matrix = p.rotated
      ? `0 -${H} ${W} 0 ${X} ${f((SHEET.height - p.y) * PT)}`
      : `${W} 0 0 ${H} ${X} ${Y}`;
    return [`q ${matrix} cm /${name} Do Q`];
  });
  return [
    ...art,
    marks(),
    `BT /F1 8 Tf ${px(SHEET.left + 2)} ${py(16)} Td ${pdfText(header)} Tj ET`,
    ruler(SHEET.left + 12, SHEET.height - 12),
  ].join("\n");
}
