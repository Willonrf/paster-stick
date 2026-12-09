"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import {
  alphaMask,
  bounds,
  traceContour,
  type Contour,
} from "@/shared/contour";
import {
  effectiveDpi,
  fullFraming,
  rotatedSize,
  type Framing,
  type Rotation,
  type Size,
} from "@/shared/framing";
import { detectFileKind, pngInfo, svgSize } from "@/shared/storage/inspect";
import {
  BLEED_MM,
  LARGEST_SIZE_MM,
  OUTLINE_MM,
  PRINT_DPI,
  SAFETY_MM,
  masterArtwork,
  type StickerFormat,
} from "@/shared/sticker-format";

const HEAD_BYTES = 256 * 1024;
const STAGE_PADDING = 28;
/** Quanto dá para aproximar: até 1/10 do recorte inteiro. */
const MAX_ZOOM = 10;

const MATERIALS = [
  { value: "fosco", label: "Vinil fosco" },
  { value: "brilho", label: "Vinil brilho" },
  { value: "holografico", label: "Holográfico" },
] as const;
const PREVIEW_SIZES = [
  { value: 50, label: "5 cm" },
  { value: 80, label: "8 cm" },
  { value: 120, label: "12 cm" },
] as const;

/** Arquivo aberto no editor: dimensões lidas do conteúdo (como no servidor). */
export interface EditableFile {
  kind: "PNG" | "SVG";
  size: Size;
}

/**
 * Lê o começo do arquivo e devolve o tipo e as dimensões; PDF (e arquivo
 * ilegível) não passa pelo editor e devolve null.
 */
export async function readEditableFile(
  file: File,
): Promise<EditableFile | null> {
  const head = new Uint8Array(await file.slice(0, HEAD_BYTES).arrayBuffer());
  const kind = detectFileKind(head);
  if (kind !== "PNG" && kind !== "SVG") return null;
  const size = kind === "PNG" ? pngInfo(head) : svgSize(head);
  return size && size.width > 0 && size.height > 0 ? { kind, size } : null;
}

interface View {
  rotation: Rotation;
  /** Largura do recorte, em unidades da imagem (o zoom). */
  width: number;
  /** Centro do recorte na imagem girada. */
  cx: number;
  cy: number;
}

function initialView(format: StickerFormat, size: Size, rotation: Rotation) {
  const f = fullFraming(format, size, rotation);
  return {
    rotation,
    width: f.width,
    cx: f.x + f.width / 2,
    cy: f.y + f.height / 2,
  };
}

/** Mantém o recorte dentro da imagem e o zoom nos limites. */
function clampView(format: StickerFormat, size: Size, view: View): View {
  const { ratio } = masterArtwork(format);
  const image = rotatedSize(size, view.rotation);
  const max = fullFraming(format, size, view.rotation).width;
  const width = Math.min(max, Math.max(max / MAX_ZOOM, view.width));
  const height = width / ratio;
  const clamp = (v: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, v));
  return {
    ...view,
    width,
    cx: clamp(view.cx, width / 2, image.width - width / 2),
    cy: clamp(view.cy, height / 2, image.height - height / 2),
  };
}

function toFraming(format: StickerFormat, view: View): Framing {
  const height = view.width / masterArtwork(format).ratio;
  return {
    x: view.cx - view.width / 2,
    y: view.cy - height / 2,
    width: view.width,
    height,
    rotation: view.rotation,
  };
}

/**
 * Desenha a imagem girada com `scale` (px da tela por unidade da imagem) e
 * o canto (0, 0) da imagem girada em (`ox`, `oy`). Sem imagem decodificada,
 * desenha um quadriculado do tamanho dela.
 */
function drawArt(
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  size: Size,
  rotation: Rotation,
  scale: number,
  ox: number,
  oy: number,
) {
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  if (rotation === 90) ctx.translate(size.height, 0);
  if (rotation === 180) ctx.translate(size.width, size.height);
  if (rotation === 270) ctx.translate(0, size.width);
  ctx.rotate((rotation * Math.PI) / 180);
  if (image) {
    ctx.drawImage(image, 0, 0, size.width, size.height);
  } else {
    ctx.fillStyle = "#E4DDF7";
    ctx.fillRect(0, 0, size.width, size.height);
  }
  ctx.restore();
}

/** Lado da moldura reduzida em que o navegador traça a prévia do contorno. */
const CONTOUR_GRID = 200;

/**
 * Contorno (D1) na moldura, com o mesmo código do servidor, numa versão
 * reduzida (`CONTOUR_GRID` px de lado). Sem a imagem decodificada, null.
 */
function previewContour(
  image: HTMLImageElement | null,
  size: Size,
  framing: Framing,
  outlineMm: number,
  frameMm: number,
): Contour | null {
  if (!image) return null;
  const canvas = document.createElement("canvas");
  canvas.width = CONTOUR_GRID;
  canvas.height = CONTOUR_GRID;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const s = CONTOUR_GRID / framing.width;
  drawArt(
    ctx,
    image,
    size,
    framing.rotation,
    s,
    -framing.x * s,
    -framing.y * s,
  );
  const { data } = ctx.getImageData(0, 0, CONTOUR_GRID, CONTOUR_GRID);
  const pxPerMm = CONTOUR_GRID / frameMm;
  return traceContour(alphaMask(data, CONTOUR_GRID, CONTOUR_GRID), {
    offset: outlineMm * pxPerMm,
    bridge: pxPerMm,
    epsilon: 0.5,
  });
}

/** Desenha o polígono do contorno (na grade reduzida) num retângulo da tela. */
function contourPath(
  ctx: CanvasRenderingContext2D,
  contour: Contour,
  x: number,
  y: number,
  scale: number,
) {
  ctx.beginPath();
  contour.polygon.forEach((p, i) =>
    (i ? ctx.lineTo : ctx.moveTo).call(ctx, x + p.x * scale, y + p.y * scale),
  );
  ctx.closePath();
}

/** Caminho da linha de corte (retângulo ou círculo) num retângulo da tela. */
function cutShape(
  ctx: CanvasRenderingContext2D,
  format: StickerFormat,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  ctx.beginPath();
  if (format === "REDONDO") {
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  } else {
    ctx.rect(x, y, w, h);
  }
}

/**
 * Editor de enquadramento: a moldura do formato fica parada e a arte se
 * move por baixo (arrastar, roda do mouse, pinça, teclado e botões).
 * Guias: linha de corte, sangria e margem de segurança. Ao lado, a prévia
 * do adesivo recortado no material e no tamanho escolhidos. Arquivo ou
 * formato novo = editor novo (o formulário troca a `key`).
 */
export function FramingEditor({
  file,
  editable,
  format,
  onChange,
}: {
  file: File;
  editable: EditableFile;
  format: StickerFormat;
  onChange: (framing: Framing) => void;
}) {
  const stageRef = useRef<HTMLCanvasElement>(null);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [view, setView] = useState<View>(() =>
    initialView(format, editable.size, 0),
  );
  const [material, setMaterial] =
    useState<(typeof MATERIALS)[number]["value"]>("brilho");
  const [previewSize, setPreviewSize] = useState<number>(80);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const [stageWidth, setStageWidth] = useState(360);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => setImage(img);
    img.onerror = () => setImage(null);
    img.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  // A tela acompanha a largura disponível
  useEffect(() => {
    const canvas = stageRef.current;
    if (!canvas?.parentElement) return;
    const observer = new ResizeObserver(([entry]) =>
      setStageWidth(Math.min(480, Math.floor(entry.contentRect.width))),
    );
    observer.observe(canvas.parentElement);
    return () => observer.disconnect();
  }, []);

  const contourMode = format === "CONTORNO";
  const [outline, setOutline] = useState<number>(OUTLINE_MM.default);
  const framing = useMemo(
    () => ({
      ...toFraming(format, view),
      ...(format === "CONTORNO" && { outlineMm: outline }),
    }),
    [format, view, outline],
  );
  useEffect(() => onChange(framing), [framing, onChange]);

  const master = masterArtwork(format);
  const contour = useMemo(
    () =>
      contourMode
        ? previewContour(
            image,
            editable.size,
            framing,
            outline,
            master.mm.width,
          )
        : null,
    [contourMode, image, editable.size, framing, outline, master.mm.width],
  );
  const frameW =
    master.ratio >= 1
      ? stageWidth - 2 * STAGE_PADDING
      : (stageWidth - 2 * STAGE_PADDING) * master.ratio;
  const frameH = frameW / master.ratio;
  const frameX = (stageWidth - frameW) / 2;
  const frameY = (stageWidth - frameH) / 2;
  const scale = frameW / framing.width;

  const update = useCallback(
    (change: (v: View) => View) =>
      setView((v) => clampView(format, editable.size, change(v))),
    [format, editable.size],
  );
  const zoom = (factor: number) =>
    update((v) => ({ ...v, width: v.width / factor }));
  const move = (dx: number, dy: number) =>
    update((v) => ({ ...v, cx: v.cx - dx / scale, cy: v.cy - dy / scale }));

  // Moldura, guias e arte
  useEffect(() => {
    const canvas = stageRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = stageWidth * dpr;
    canvas.height = stageWidth * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#1E1B2E";
    ctx.fillRect(0, 0, stageWidth, stageWidth);
    drawArt(
      ctx,
      image,
      editable.size,
      view.rotation,
      scale,
      frameX - framing.x * scale,
      frameY - framing.y * scale,
    );
    // Fora da moldura fica escuro
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, stageWidth, stageWidth);
    ctx.rect(frameX, frameY, frameW, frameH);
    ctx.fillStyle = "rgb(30 27 46 / 0.6)";
    ctx.fill("evenodd");
    ctx.restore();

    if (contourMode) {
      // Contorno: o corte segue a arte (prévia traçada no navegador)
      if (contour) {
        const k = frameW / CONTOUR_GRID;
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgb(30 27 46 / 0.6)";
        contourPath(ctx, contour, frameX, frameY, k);
        ctx.stroke();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#FFFFFF";
        ctx.stroke();
      }
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgb(255 255 255 / 0.6)";
      ctx.strokeRect(frameX, frameY, frameW, frameH);
      ctx.setLineDash([]);
      return;
    }
    const mm = frameW / master.mm.width;
    const bleed = BLEED_MM * mm;
    const safety = (BLEED_MM + SAFETY_MM) * mm;
    // Sangria: faixa rosa entre a borda e o corte
    ctx.save();
    ctx.beginPath();
    ctx.rect(frameX, frameY, frameW, frameH);
    if (format === "REDONDO") {
      ctx.ellipse(
        frameX + frameW / 2,
        frameY + frameH / 2,
        frameW / 2 - bleed,
        frameH / 2 - bleed,
        0,
        0,
        Math.PI * 2,
      );
    } else {
      ctx.rect(
        frameX + bleed,
        frameY + bleed,
        frameW - 2 * bleed,
        frameH - 2 * bleed,
      );
    }
    ctx.fillStyle = "rgb(236 72 153 / 0.35)";
    ctx.fill("evenodd");
    ctx.restore();
    // Linha de corte
    ctx.lineWidth = 2;
    ctx.strokeStyle = "#FFFFFF";
    cutShape(
      ctx,
      format,
      frameX + bleed,
      frameY + bleed,
      frameW - 2 * bleed,
      frameH - 2 * bleed,
    );
    ctx.stroke();
    // Margem de segurança
    ctx.setLineDash([6, 4]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = "#FACC15";
    cutShape(
      ctx,
      format,
      frameX + safety,
      frameY + safety,
      frameW - 2 * safety,
      frameH - 2 * safety,
    );
    ctx.stroke();
    ctx.setLineDash([]);
  }, [
    image,
    view,
    stageWidth,
    format,
    editable.size,
    framing.x,
    framing.y,
    scale,
    frameX,
    frameY,
    frameW,
    frameH,
    master.mm.width,
    view.rotation,
    contourMode,
    contour,
  ]);

  // Prévia: só a área dentro do corte, no material e no tamanho escolhidos
  const previewPx = Math.round((previewSize / LARGEST_SIZE_MM) * 180);
  useEffect(() => {
    const canvas = previewRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    if (contourMode) {
      // Adesivo branco na forma do corte, com a arte por cima
      const box = contour ? bounds(contour.polygon) : null;
      const long = box ? Math.max(box.width, box.height) : 1;
      const k = previewPx / long;
      const w = box ? Math.max(1, box.width * k) : previewPx;
      const h = box ? Math.max(1, box.height * k) : previewPx;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (!contour || !box) return;
      ctx.save();
      contourPath(ctx, contour, -box.x * k, -box.y * k, k);
      ctx.fillStyle = "#FFFFFF";
      ctx.fill();
      ctx.clip();
      const s = (k * CONTOUR_GRID) / framing.width;
      drawArt(
        ctx,
        image,
        editable.size,
        view.rotation,
        s,
        -box.x * k - framing.x * s,
        -box.y * k - framing.y * s,
      );
      ctx.restore();
      return;
    }
    const cutW = framing.width * (1 - (2 * BLEED_MM) / master.mm.width);
    const cutH = cutW / master.ratio;
    const w = master.ratio >= 1 ? previewPx : previewPx * master.ratio;
    const h = w / master.ratio;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    cutShape(ctx, format, 0, 0, w, h);
    ctx.clip();
    const s = w / cutW;
    const left = framing.x + (framing.width - cutW) / 2;
    const top = framing.y + (framing.height - cutH) / 2;
    drawArt(ctx, image, editable.size, view.rotation, s, -left * s, -top * s);
    ctx.restore();
  }, [
    image,
    framing.x,
    framing.y,
    framing.width,
    framing.height,
    previewPx,
    format,
    master.mm.width,
    master.ratio,
    editable.size,
    view.rotation,
    contourMode,
    contour,
  ]);

  function onPointerDown(event: PointerEvent<HTMLCanvasElement>) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });
  }
  function onPointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const map = pointers.current;
    const before = map.get(event.pointerId);
    if (!before) return;
    const now = { x: event.clientX, y: event.clientY };
    if (map.size === 2) {
      // Pinça: a distância entre os dedos muda o zoom
      const other = [...map.entries()].find(
        ([id]) => id !== event.pointerId,
      )![1];
      const d0 = Math.hypot(before.x - other.x, before.y - other.y);
      const d1 = Math.hypot(now.x - other.x, now.y - other.y);
      if (d0 > 0) zoom(d1 / d0);
    } else {
      move(now.x - before.x, now.y - before.y);
    }
    map.set(event.pointerId, now);
  }
  function onPointerUp(event: PointerEvent<HTMLCanvasElement>) {
    pointers.current.delete(event.pointerId);
  }
  function onWheel(event: WheelEvent<HTMLCanvasElement>) {
    zoom(Math.exp(-event.deltaY * 0.0015));
  }
  function onKeyDown(event: KeyboardEvent<HTMLCanvasElement>) {
    const step = 10;
    const keys: Record<string, () => void> = {
      ArrowLeft: () => move(step, 0),
      ArrowRight: () => move(-step, 0),
      ArrowUp: () => move(0, step),
      ArrowDown: () => move(0, -step),
      "+": () => zoom(1.1),
      "=": () => zoom(1.1),
      "-": () => zoom(1 / 1.1),
    };
    const action = keys[event.key];
    if (action) {
      event.preventDefault();
      action();
    }
  }

  // No contorno, o lado maior da caixa do corte vira o maior tamanho
  const contourBox = contour ? bounds(contour.polygon) : null;
  const dpi =
    editable.kind !== "PNG"
      ? null
      : contourBox
        ? Math.floor(
            (Math.max(contourBox.width, contourBox.height) *
              (framing.width / CONTOUR_GRID)) /
              (LARGEST_SIZE_MM / 25.4),
          )
        : effectiveDpi(format, framing);
  const lowResolution = dpi !== null && dpi < PRINT_DPI;

  return (
    <div className="framing-editor">
      <div className="framing-stage">
        <canvas
          ref={stageRef}
          style={{ width: stageWidth, height: stageWidth }}
          tabIndex={0}
          aria-label="Enquadramento da arte: arraste para mover, use a roda ou a pinça para aproximar; no teclado, setas movem e + e − aproximam"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onWheel={onWheel}
          onKeyDown={onKeyDown}
        />
        <div
          className="framing-tools"
          role="group"
          aria-label="Ajustes do enquadramento"
        >
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => zoom(1.25)}
          >
            Aproximar
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => zoom(0.8)}
          >
            Afastar
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              setView(
                initialView(
                  format,
                  editable.size,
                  ((view.rotation + 90) % 360) as Rotation,
                ),
              )
            }
          >
            Girar 90°
          </button>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() =>
              setView(initialView(format, editable.size, view.rotation))
            }
          >
            Arte inteira
          </button>
        </div>
        {contourMode && (
          <div className="field">
            <label htmlFor="borda-contorno">
              Borda branca: {outline.toLocaleString("pt-BR")} mm
            </label>
            <input
              id="borda-contorno"
              type="range"
              min={OUTLINE_MM.min}
              max={OUTLINE_MM.max}
              step={0.5}
              value={outline}
              onChange={(e) => setOutline(Number(e.target.value))}
            />
          </div>
        )}
        {contourMode ? (
          <p className="product-meta">
            {contour
              ? "A linha branca é o corte: segue a arte, com a borda branca em volta. O lado maior do corte vira o tamanho do adesivo."
              : "A prévia do corte aparece quando a imagem abre aqui; o corte é traçado pela transparência da arte."}
            {contour && contour.parts > 1 && (
              <strong>
                {" "}
                A arte tem partes separadas: o corte vai em volta de todas, numa
                forma só. Aproxime as partes ou aumente a borda.
              </strong>
            )}
          </p>
        ) : (
          <ul className="framing-legend">
            <li>
              <span className="swatch swatch-cut" /> Linha de corte
            </li>
            <li>
              <span className="swatch swatch-bleed" /> Sangria ({BLEED_MM} mm):
              impressa, pode ser cortada
            </li>
            <li>
              <span className="swatch swatch-safety" /> Margem de segurança:
              textos e detalhes dentro dela
            </li>
          </ul>
        )}
        <p
          className={lowResolution ? "alert alert-accent" : "product-meta"}
          role="status"
        >
          {dpi === null
            ? "Arte vetorial (SVG): imprime nítida em qualquer tamanho."
            : `Resolução no adesivo de ${LARGEST_SIZE_MM / 10} cm: ${dpi} dpi${
                lowResolution
                  ? ` (mínimo ${PRINT_DPI}). Afaste o zoom ou envie uma imagem maior.`
                  : "."
              }`}
          {view.rotation !== 0 && ` Girada ${view.rotation}°.`}
        </p>
      </div>
      <div className="framing-preview stack-sm">
        <h3>Prévia do adesivo</h3>
        <div className={`sticker-surface surface-${material}`}>
          <canvas
            ref={previewRef}
            className={
              contourMode
                ? "sticker-contour"
                : `sticker-cut sticker-${format === "REDONDO" ? "round" : "rect"}`
            }
            aria-hidden="true"
          />
        </div>
        <div className="form-row">
          <div className="field">
            <label htmlFor="previa-material">Material</label>
            <select
              id="previa-material"
              value={material}
              onChange={(e) => setMaterial(e.target.value as typeof material)}
            >
              {MATERIALS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="previa-tamanho">Tamanho</label>
            <select
              id="previa-tamanho"
              value={previewSize}
              onChange={(e) => setPreviewSize(Number(e.target.value))}
            >
              {PREVIEW_SIZES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
