"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "../_lib/auth-actions";

type Action = (state: FormState, form: FormData) => Promise<FormState>;

/** Formulário de Server Action com mensagens de erro/sucesso acessíveis. */
export function ActionForm({
  action,
  submitLabel,
  children,
  variant = "cta",
}: {
  action: Action;
  submitLabel: string;
  children: ReactNode;
  variant?: "cta" | "outline";
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return (
    <form action={formAction} className="stack">
      {children}
      {state.error && (
        <p className="field-error" role="alert">
          {state.error}
        </p>
      )}
      {state.message && (
        <p className="alert" role="status">
          {state.message}
        </p>
      )}
      <button className={`btn btn-${variant}`} disabled={pending}>
        {pending ? "Aguarde…" : submitLabel}
      </button>
    </form>
  );
}
