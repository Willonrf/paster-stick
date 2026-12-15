"use client";

import { useRef, useState, type ReactNode } from "react";
import { CloseIcon } from "../../../_components/icons";

/**
 * Imagem do produto ampliada: o gatilho é um link para a própria imagem (sem
 * JavaScript, abre a imagem); com JavaScript abre um <dialog> com a imagem
 * grande. Clicar na imagem aproxima 2,5× no ponto clicado e o ponteiro move a
 * área vista; no celular vale também a pinça do navegador.
 */
export function ProductZoom({
  imageUrl,
  alt,
  children,
}: {
  imageUrl: string;
  alt: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [zoomed, setZoomed] = useState(false);
  const [origin, setOrigin] = useState("50% 50%");

  const point = (event: React.PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - box.left) / box.width) * 100;
    const y = ((event.clientY - box.top) / box.height) * 100;
    setOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
  };

  return (
    <>
      <a
        href={imageUrl}
        className="zoom-trigger"
        aria-haspopup="dialog"
        aria-label={`Ampliar a imagem: ${alt}`}
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          setZoomed(false);
          dialog.current?.showModal();
        }}
      >
        {children}
        <span className="zoom-hint" aria-hidden="true">
          Ampliar
        </span>
      </a>
      <dialog
        ref={dialog}
        className="zoom"
        aria-label="Imagem ampliada"
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <button
          type="button"
          className="icon-button zoom-close"
          aria-label="Fechar"
          onClick={() => dialog.current?.close()}
        >
          <CloseIcon />
        </button>
        <button
          type="button"
          className="zoom-stage"
          aria-label={zoomed ? "Afastar" : "Aproximar"}
          aria-pressed={zoomed}
          onPointerMove={(event) => zoomed && point(event)}
          onClick={(event) => {
            point(event as unknown as React.PointerEvent<HTMLElement>);
            setZoomed((z) => !z);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- imagem de vitrine já em tamanho final, carregada só ao abrir */}
          <img
            src={imageUrl}
            alt={alt}
            loading="lazy"
            style={{
              transform: zoomed ? "scale(2.5)" : undefined,
              transformOrigin: origin,
            }}
          />
        </button>
      </dialog>
    </>
  );
}
