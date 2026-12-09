"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CloseIcon } from "./icons";

/**
 * Painel lateral sobre a página: <dialog> nativo com showModal() (foco preso,
 * Esc fecha, fundo inerte). O gatilho é um link para `fallbackHref`, que
 * funciona sem JavaScript; com JavaScript ele abre o painel.
 * `openEvent`: nome de um evento da janela que também abre o painel.
 */
export function Drawer({
  title,
  side = "right",
  trigger,
  triggerLabel,
  triggerClassName,
  fallbackHref,
  openEvent,
  onOpen,
  children,
}: {
  title: string;
  side?: "left" | "right";
  trigger: ReactNode;
  triggerLabel: string;
  triggerClassName?: string;
  fallbackHref: string;
  openEvent?: string;
  onOpen?: () => void;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = `drawer-${title.toLowerCase().replace(/\W+/g, "-")}`;

  const open = () => {
    if (!dialog.current?.open) dialog.current?.showModal();
    onOpen?.();
  };

  useEffect(() => {
    if (!openEvent) return;
    const listener = () => open();
    window.addEventListener(openEvent, listener);
    return () => window.removeEventListener(openEvent, listener);
  });

  return (
    <>
      <a
        href={fallbackHref}
        className={triggerClassName}
        aria-label={triggerLabel}
        aria-haspopup="dialog"
        onClick={(event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey) return;
          event.preventDefault();
          open();
        }}
      >
        {trigger}
      </a>
      <dialog
        ref={dialog}
        className={`drawer drawer-${side}`}
        aria-labelledby={titleId}
        // Clique no fundo (fora do painel) fecha
        onClick={(event) => {
          if (event.target === dialog.current) dialog.current.close();
        }}
      >
        <div className="drawer-panel">
          <div className="drawer-head">
            <h2 id={titleId} className="h3">
              {title}
            </h2>
            <button
              type="button"
              className="icon-button"
              aria-label="Fechar"
              onClick={() => dialog.current?.close()}
            >
              <CloseIcon />
            </button>
          </div>
          {/* Navegar por um link dentro do painel fecha o painel */}
          <div
            className="drawer-body"
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("a")) {
                dialog.current?.close();
              }
            }}
          >
            {children}
          </div>
        </div>
      </dialog>
    </>
  );
}
