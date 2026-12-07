"use client";

import { useActionState } from "react";
import { FormFeedback, type ActionState } from "./action-form";

/** Botão de ação numa linha de tabela (campos ocultos + mensagem acessível). */
export function InlineAction({
  action,
  fields,
  label,
  accessibleLabel,
  children,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  label: string;
  accessibleLabel?: string;
  /** Campos extras preenchidos no navegador (ex.: Device ID). */
  children?: React.ReactNode;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    action,
    {},
  );
  return (
    <form action={formAction} className="inline-form">
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <button
        className="btn btn-outline btn-sm"
        disabled={pending}
        aria-label={accessibleLabel}
      >
        {label}
      </button>
      <FormFeedback state={{ error: state.error }} />
    </form>
  );
}
