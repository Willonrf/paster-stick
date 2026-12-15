import { getImageProps } from "next/image";
import { dimensionsMm, type StickerFormat } from "@/shared/sticker-format";
import { isOptimizable } from "../../../_components/product-card";

/** Cartão de crédito (ISO/IEC 7810 ID-1), referência de tamanho conhecida. */
const CARD = { width: 85.6, height: 53.98 };
const GAP = 8;
const LABEL = 16;

const cm = (mm: number) =>
  (mm / 10).toLocaleString("pt-BR", { maximumFractionDigits: 1 });

/**
 * Os tamanhos do adesivo ao lado de um cartão de crédito, na mesma escala
 * (a tela não garante o tamanho real, mas a proporção sim).
 */
export function SizeCompare({
  format,
  sizesMm,
  imageUrl,
}: {
  format: StickerFormat;
  /** Lado maior de cada tamanho à venda, em mm. */
  sizesMm: number[];
  imageUrl: string | null;
}) {
  // A arte é pequena no desenho: a versão reduzida basta
  const art =
    imageUrl && isOptimizable(imageUrl)
      ? getImageProps({ src: imageUrl, alt: "", width: 128, height: 128 }).props
          .src
      : imageUrl;
  const stickers = sizesMm.map((side) => ({
    side,
    ...dimensionsMm(format, side),
  }));
  const tallest = Math.max(CARD.height, ...stickers.map((s) => s.height));
  let x = 0;
  const items = [
    { kind: "card" as const, ...CARD, side: 0 },
    ...stickers.map((s) => ({ kind: "sticker" as const, ...s })),
  ].map((item) => {
    const placed = { ...item, x, y: tallest - item.height };
    x += item.width + GAP;
    return placed;
  });
  const width = x - GAP;
  const round = format === "REDONDO";
  const description = `Comparação de tamanho: ${stickers
    .map((s) => `${cm(s.side)} cm`)
    .join(", ")} ao lado de um cartão de crédito de 8,6 × 5,4 cm.`;

  return (
    <figure className="size-compare">
      <svg
        viewBox={`-1 -1 ${width + 2} ${tallest + LABEL + 2}`}
        role="img"
        aria-label={description}
      >
        <defs>
          {items.map(
            (item, i) =>
              item.kind === "sticker" && (
                <clipPath id={`size-clip-${i}`} key={i}>
                  {round ? (
                    <circle
                      cx={item.x + item.width / 2}
                      cy={item.y + item.height / 2}
                      r={item.width / 2}
                    />
                  ) : (
                    <rect
                      x={item.x}
                      y={item.y}
                      width={item.width}
                      height={item.height}
                      rx={2}
                    />
                  )}
                </clipPath>
              ),
          )}
        </defs>
        {items.map((item, i) =>
          item.kind === "card" ? (
            <g key={i}>
              <rect
                x={item.x}
                y={item.y}
                width={item.width}
                height={item.height}
                rx={3.2}
                className="size-card"
              />
              <rect
                x={item.x + 8}
                y={item.y + 16}
                width={11}
                height={8.5}
                rx={1.5}
                className="size-chip"
              />
              <text
                x={item.x + item.width / 2}
                y={tallest + LABEL - 3}
                className="size-label"
              >
                Cartão
              </text>
            </g>
          ) : (
            <g key={i}>
              {art ? (
                <image
                  href={art}
                  x={item.x}
                  y={item.y}
                  width={item.width}
                  height={item.height}
                  preserveAspectRatio="xMidYMid slice"
                  clipPath={`url(#size-clip-${i})`}
                />
              ) : (
                <rect
                  x={item.x}
                  y={item.y}
                  width={item.width}
                  height={item.height}
                  clipPath={`url(#size-clip-${i})`}
                  className="size-fill"
                />
              )}
              {round ? (
                <circle
                  cx={item.x + item.width / 2}
                  cy={item.y + item.height / 2}
                  r={item.width / 2}
                  className="size-edge"
                />
              ) : (
                <rect
                  x={item.x}
                  y={item.y}
                  width={item.width}
                  height={item.height}
                  rx={2}
                  className="size-edge"
                />
              )}
              <text
                x={item.x + item.width / 2}
                y={tallest + LABEL - 3}
                className="size-label"
              >
                {cm(item.side)} cm
              </text>
            </g>
          ),
        )}
      </svg>
      <figcaption className="product-meta">
        Na mesma escala de um cartão de crédito (8,6 × 5,4 cm).
        {format === "CONTORNO" &&
          " No contorno, a medida é o lado maior do corte."}
      </figcaption>
    </figure>
  );
}
