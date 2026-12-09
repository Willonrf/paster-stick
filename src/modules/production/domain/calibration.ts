import { BLEED_MM, dimensionsMm } from "@/shared/sticker-format";

/**
 * Folha de calibração A4 (etapa 12): impressa em "Tamanho real", laminada e
 * cortada na ScanNCut para medir a margem real da impressora, a escala, a
 * leitura das marcas de registro através da laminação e o desvio do corte.
 * Tudo em milímetros, com a origem no canto superior esquerdo da folha.
 */

export const A4 = { width: 210, height: 297 } as const;

/** Distância das marcas de registro até a borda (candidata; o teste confirma). */
export const MARK_INSET_MM = 10;
export const MARK_SIZE = 5;

export interface SampleSticker {
  label: string;
  shape: "rect" | "circle";
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Amostras de 5 cm (quadrado, retrato, redondo) e de 8 cm, com sangria. */
export const SAMPLES: SampleSticker[] = [
  sample("Quadrado 5 cm", "rect", 25, 70, dimensionsMm("QUADRADO", 50)),
  sample(
    "Retrato 5 cm",
    "rect",
    85,
    70,
    dimensionsMm("RETANGULAR_RETRATO", 50),
  ),
  sample("Redondo 5 cm", "circle", 135, 70, dimensionsMm("REDONDO", 50)),
  sample("Quadrado 8 cm", "rect", 25, 150, dimensionsMm("QUADRADO", 80)),
  sample("Redondo 8 cm", "circle", 112, 150, dimensionsMm("REDONDO", 80)),
];

function sample(
  label: string,
  shape: SampleSticker["shape"],
  x: number,
  y: number,
  size: { width: number; height: number },
): SampleSticker {
  return { label, shape, x, y, ...size };
}

const n = (value: number) => Number(value.toFixed(2));

/** Contorno de corte de uma amostra (sem sangria). */
export function cutPath(s: SampleSticker): string {
  if (s.shape === "circle") {
    const r = s.width / 2;
    return `<circle cx="${n(s.x + r)}" cy="${n(s.y + r)}" r="${n(r)}" />`;
  }
  return `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.width)}" height="${n(s.height)}" />`;
}

/** Área impressa da amostra: o corte mais a sangria em volta. */
function bleedShape(s: SampleSticker, fill: string): string {
  if (s.shape === "circle") {
    const r = s.width / 2;
    return `<circle cx="${n(s.x + r)}" cy="${n(s.y + r)}" r="${n(r + BLEED_MM)}" fill="${fill}" />`;
  }
  return `<rect x="${n(s.x - BLEED_MM)}" y="${n(s.y - BLEED_MM)}" width="${n(s.width + 2 * BLEED_MM)}" height="${n(s.height + 2 * BLEED_MM)}" fill="${fill}" />`;
}

/** Marcas de registro: quadrado cheio no canto superior esquerdo e "L" nos outros. */
export function registrationMarks(): string {
  const i = MARK_INSET_MM;
  const right = A4.width - i;
  const bottom = A4.height - i;
  const l = 10;
  return [
    `<rect x="${i}" y="${i}" width="${MARK_SIZE}" height="${MARK_SIZE}" fill="#000" />`,
    `<path d="M${right - l} ${i}H${right}V${i + l}" />`,
    `<path d="M${i} ${bottom - l}V${bottom}H${i + l}" />`,
    `<path d="M${right - l} ${bottom}H${right}V${bottom - l}" />`,
  ].join("");
}

/** Molduras a 3, 5 e 8 mm da borda: a última que sair inteira é a margem real. */
function marginFrames(): string {
  return [3, 5, 8]
    .map(
      (m) =>
        `<rect x="${m}" y="${m}" width="${A4.width - 2 * m}" height="${A4.height - 2 * m}" fill="none" stroke="#888" stroke-width="0.2" stroke-dasharray="1 1" />`,
    )
    .join("");
}

/** Régua de 100 mm com traço a cada milímetro (confere a escala). */
function ruler(x: number, y: number): string {
  const ticks = Array.from({ length: 101 }, (_, mm) => {
    const h = mm % 10 === 0 ? 4 : mm % 5 === 0 ? 2.5 : 1.5;
    return `<line x1="${x + mm}" y1="${y}" x2="${x + mm}" y2="${y + h}" />`;
  }).join("");
  return `<g stroke="#000" stroke-width="0.15">${ticks}<line x1="${x}" y1="${y}" x2="${x + 100}" y2="${y}" /></g><text x="${x}" y="${y + 8}" font-size="3">100 mm: meça com uma régua; diferença = escala errada</text>`;
}

const svg = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${A4.width}mm" height="${A4.height}mm" viewBox="0 0 ${A4.width} ${A4.height}" font-family="sans-serif">${body}</svg>`;

/** Folha para imprimir: margens, réguas, marcas e amostras com sangria. */
export function calibrationPrintSvg(): string {
  const samples = SAMPLES.map(
    (s) =>
      `${bleedShape(s, "#EC4899")}${
        s.shape === "circle"
          ? `<circle cx="${n(s.x + s.width / 2)}" cy="${n(s.y + s.width / 2)}" r="${n(s.width / 2)}" fill="#6D28D9" />`
          : `<rect x="${n(s.x)}" y="${n(s.y)}" width="${n(s.width)}" height="${n(s.height)}" fill="#6D28D9" />`
      }<g fill="none" stroke="#fff" stroke-width="0.2">${cutPath(s)}</g><text x="${n(s.x)}" y="${n(s.y + s.height + 7)}" font-size="3">${s.label}</text>`,
  ).join("");
  return svg(
    [
      marginFrames(),
      `<g fill="none" stroke="#000" stroke-width="0.8">${registrationMarks()}</g>`,
      `<text x="20" y="25" font-size="5" font-weight="bold">Paster Stick · folha de calibração A4</text>`,
      `<text x="20" y="31" font-size="3">Imprima em "Tamanho real" (100%), lamine e corte com o arquivo de corte. Rosa = sangria de ${BLEED_MM} mm; linha branca = corte.</text>`,
      ruler(20, 40),
      `<g transform="translate(200 40) rotate(90)">${ruler(0, 0)}</g>`,
      samples,
    ].join(""),
  );
}

/** Arquivo de corte (SVG em mm, mesma origem da folha): só marcas e contornos. */
export function calibrationCutSvg(): string {
  return svg(
    `<g fill="none" stroke="#000" stroke-width="0.3">${registrationMarks()}${SAMPLES.map(cutPath).join("")}</g>`,
  );
}
