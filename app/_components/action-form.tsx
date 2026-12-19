"use client";

import { useActionState, type ReactNode } from "react";

export interface ActionState {
  error?: string;
  message?: string;
}

type Action<S extends ActionState> = (
  state: Awaited<S>,
  form: FormData,
) => Promise<S>;

/** Formulário de Server Action com mensagens de erro/sucesso acessíveis. */
export function ActionForm<S extends ActionState>({
  action,
  submitLabel,
  children,
  variant = "cta",
}: {
  action: Action<S>;
  submitLabel: string;
  children: ReactNode;
  variant?: "cta" | "primary" | "outline";
}) {
  const [state, formAction, pending] = useActionState<S, FormData>(
    action,
    {} as Awaited<S>,
  );
  return (
    <form action={formAction} className="stack">
      {children}
      <FormFeedback state={state} />
      <button className={`btn btn-${variant}`} disabled={pending}>
        {pending ? "Aguarde…" : submitLabel}
      </button>
    </form>
  );
}

export function FormFeedback({ state }: { state: ActionState }) {
  return (
    <>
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
    </>
  );
}
