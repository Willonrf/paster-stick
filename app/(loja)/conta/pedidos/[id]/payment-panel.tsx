"use client";

import Script from "next/script";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  FormFeedback,
  type ActionState,
} from "../../../../_components/action-form";
import {
  currentDeviceId,
  useMercadoPagoSecurity,
} from "../../../../_components/device-id";
import { payWithCardAction } from "../../../../_lib/payment-actions";

/** Enquanto o pagamento não confirma, recarrega os dados do servidor. */
export function AutoRefresh({ everyMs = 4000 }: { everyMs?: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => router.refresh(), everyMs);
    return () => clearInterval(timer);
  }, [router, everyMs]);
  return null;
}

export function CopyCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="stack">
      <label className="visually-hidden" htmlFor="pix-code">
        Pix copia e cola
      </label>
      <textarea
        id="pix-code"
        className="code-box pix-code"
        readOnly
        rows={3}
        value={code}
        onFocus={(e) => e.currentTarget.select()}
      />
      <button
        type="button"
        className="btn btn-outline"
        onClick={async () => {
          await navigator.clipboard.writeText(code);
          setCopied(true);
        }}
      >
        {copied ? "Código copiado!" : "Copiar código Pix"}
      </button>
    </div>
  );
}

/** Ambiente de teste (sem Mercado Pago): cartão aprovado ou recusado. */
/** Erro já mostrado pela página (recusa do último cartão) não se repete aqui. */
function withoutShown(state: ActionState, shownError: string | null) {
  return state.error && state.error === shownError
    ? { ...state, error: undefined }
    : state;
}

export function SimulatedCard({
  orderId,
  email,
  shownError,
}: {
  orderId: string;
  email: string;
  shownError: string | null;
}) {
  const [state, setState] = useState<ActionState>({});
  const [pending, setPending] = useState(false);
  const router = useRouter();
  return (
    <form
      className="stack"
      onSubmit={async (event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const debit = form.get("type") === "debit_card";
        setPending(true);
        setState(
          await payWithCardAction(orderId, {
            token: form.get("token"),
            payment_method_id: debit ? "debvisa" : "visa",
            payment_type_id: debit ? "debit_card" : "credit_card",
            installments: 1,
            payer: { email },
          }),
        );
        setPending(false);
        router.refresh();
      }}
    >
      <div className="field">
        <label htmlFor="simulated-card-type">Tipo</label>
        <select id="simulated-card-type" name="type" defaultValue="credit_card">
          <option value="credit_card">Crédito</option>
          <option value="debit_card">Débito</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="simulated-card">Cartão de teste</label>
        <select
          id="simulated-card"
          name="token"
          defaultValue="simulado-aprovado"
        >
          <option value="simulado-aprovado">Aprovado</option>
          <option value="simulado-recusado">Recusado (sem limite)</option>
        </select>
      </div>
      <FormFeedback state={withoutShown(state, shownError)} />
      <button className="btn btn-cta" disabled={pending}>
        {pending ? "Pagando…" : "Pagar com cartão de teste"}
      </button>
    </form>
  );
}

interface BrickController {
  unmount(): void;
}

declare global {
  interface Window {
    MercadoPago?: new (
      publicKey: string,
      options: { locale: string },
    ) => {
      bricks(): {
        create(
          brick: "cardPayment",
          containerId: string,
          settings: object,
        ): Promise<BrickController>;
      };
    };
  }
}

/**
 * Card Payment Brick do Mercado Pago: o cartão é digitado num iframe do
 * Mercado Pago e só o token chega ao nosso servidor (PCI SAQ A).
 */
export function CardPayment({
  shownError,
  orderId,
  amountCents,
  email,
  publicKey,
  maxInstallments,
}: {
  shownError: string | null;
  orderId: string;
  amountCents: number;
  email: string;
  publicKey: string;
  maxInstallments: number;
}) {
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<ActionState>({});
  // O token do cartão é de uso único: após recusa o Brick é recriado vazio
  const [attempt, setAttempt] = useState(0);
  useMercadoPagoSecurity(true);
  const router = useRouter();
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!loaded || !window.MercadoPago || !publicKey) return;
    let controller: BrickController | undefined;
    let cancelled = false;
    const mp = new window.MercadoPago(publicKey, { locale: "pt-BR" });
    mp.bricks()
      .create("cardPayment", "card-payment-brick", {
        initialization: { amount: amountCents / 100, payer: { email } },
        customization: {
          paymentMethods: {
            maxInstallments,
            types: { included: ["credit_card", "debit_card"] },
          },
        },
        callbacks: {
          onReady: () => {},
          onSubmit: async (data: unknown, additional?: unknown) => {
            const result = await payWithCardAction(
              orderId,
              data,
              additional,
              currentDeviceId(),
            );
            setState(result);
            if (result.error) setAttempt((n) => n + 1);
            router.refresh();
          },
          onError: (error: unknown) =>
            console.error("Card Payment Brick", error),
        },
      })
      .then((created) => {
        if (cancelled) created.unmount();
        else controller = created;
      });
    return () => {
      cancelled = true;
      controller?.unmount();
    };
  }, [
    loaded,
    publicKey,
    orderId,
    amountCents,
    email,
    maxInstallments,
    router,
    attempt,
  ]);

  if (!publicKey) {
    return (
      <p className="product-meta">
        Pagamento com cartão indisponível no momento. Use o Pix.
      </p>
    );
  }
  return (
    <div className="stack">
      <Script
        src="https://sdk.mercadopago.com/js/v2"
        onReady={() => setLoaded(true)}
      />
      <div id="card-payment-brick" ref={container} />
      <FormFeedback state={withoutShown(state, shownError)} />
    </div>
  );
}
