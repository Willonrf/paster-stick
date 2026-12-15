"use client";

import { useRef, useState } from "react";

/**
 * Imprime o PDF do lote: carrega num iframe da mesma origem e abre o
 * diálogo de impressão do sistema (a impressora padrão já vem marcada).
 */
export function PrintBatchButton({ src }: { src: string }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [loading, setLoading] = useState(false);

  const print = () => {
    const iframe = frame.current!;
    const open = () => {
      setLoading(false);
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(src, "_blank", "noopener");
      }
    };
    if (iframe.dataset.loaded) return open();
    setLoading(true);
    iframe.onload = () => {
      iframe.dataset.loaded = "1";
      open();
    };
    iframe.src = src;
  };

  return (
    <>
      <button
        type="button"
        className="btn btn-primary"
        onClick={print}
        disabled={loading}
      >
        {loading ? "Abrindo o PDF…" : "Imprimir"}
      </button>
      <iframe ref={frame} title="PDF do lote" className="print-frame" />
    </>
  );
}
