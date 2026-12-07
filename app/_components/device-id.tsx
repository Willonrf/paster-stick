"use client";

import { useEffect, useRef } from "react";

declare global {
  interface Window {
    /** Definido pelo security.js do Mercado Pago. */
    MP_DEVICE_SESSION_ID?: string;
  }
}

const SCRIPT_ID = "mp-security";

/** Device ID atual (null até o script do Mercado Pago gerar). */
export const currentDeviceId = () =>
  typeof window === "undefined" ? null : (window.MP_DEVICE_SESSION_ID ?? null);

/**
 * Carrega o script de segurança do Mercado Pago, que identifica o aparelho
 * para o antifraude (Device ID, enviado no header X-meli-session-id). Só com o
 * gateway real: no simulado (desenvolvimento, E2E) nada é carregado.
 */
export function useMercadoPagoSecurity(enabled: boolean) {
  useEffect(() => {
    if (!enabled || document.getElementById(SCRIPT_ID)) return;
    const script = document.createElement("script");
    script.id = SCRIPT_ID;
    script.src = "https://www.mercadopago.com/v2/security.js";
    script.async = true;
    script.setAttribute("view", "checkout");
    document.head.appendChild(script);
  }, [enabled]);
}

/** Campo oculto `deviceId` do formulário, preenchido quando o script gera o id. */
export function DeviceIdField({ enabled }: { enabled: boolean }) {
  useMercadoPagoSecurity(enabled);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!enabled) return;
    const timer = setInterval(() => {
      const id = currentDeviceId();
      if (id && input.current) {
        input.current.value = id;
        clearInterval(timer);
      }
    }, 500);
    return () => clearInterval(timer);
  }, [enabled]);
  return enabled ? <input ref={input} type="hidden" name="deviceId" /> : null;
}
