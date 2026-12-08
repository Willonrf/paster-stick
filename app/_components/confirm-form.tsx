"use client";

import {
  startTransition,
  useActionState,
  useId,
  useRef,
  type ReactNode,
} from "react";
import { FormFeedback, type ActionState } from "./action-form";

/**
 * Formulário de transição irreversível: o envio abre uma confirmação (Nielsen:
 * prevenção de erros) e só segue se a pessoa confirmar. A ação roda numa
 * transição, não pelo `action` do form: assim o React não limpa os campos e,
 * se a regra recusar, o que foi digitado continua lá para corrigir.
 */
export function ConfirmForm({
  action,
  fields,
  submitLabel,
  confirmTitle,
  confirmText,
  children,
}: {
  action: (state: ActionState, form: FormData) => Promise<ActionState>;
  fields: Record<string, string>;
  submitLabel: string;
  confirmTitle: string;
  confirmText: ReactNode;
  children?: ReactNode;
}) {
  const [state, formAction, pending] = useActionState<ActionState, FormData>(
    action,
    {},
  );
  const form = useRef<HTMLFormElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  return (
    <form
      ref={form}
      className="stack"
      onSubmit={(event) => {
        event.preventDefault();
        dialog.current?.showModal();
      }}
    >
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {children}
      <FormFeedback state={state} />
      <button className="btn btn-outline" disabled={pending}>
        {pending ? "Aguarde…" : submitLabel}
      </button>
      <dialog ref={dialog} className="confirm-dialog" aria-labelledby={titleId}>
        <h2 id={titleId} className="h3">
          {confirmTitle}
        </h2>
        <div className="stack">{confirmText}</div>
        <div className="actions">
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => dialog.current?.close()}
          >
            Voltar
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              dialog.current?.close();
              const data = new FormData(form.current!);
              startTransition(() => formAction(data));
            }}
          >
            Confirmar
          </button>
        </div>
      </dialog>
    </form>
  );
}
