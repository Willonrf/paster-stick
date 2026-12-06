"use client";

import { useActionState } from "react";
import {
  confirmTwoFactorAction,
  enableTwoFactorAction,
} from "../_lib/auth-actions";

/** Ativação do 2FA: senha → chave do autenticador + códigos de recuperação → código. */
export function TwoFactorSetup({ next }: { next: string }) {
  const [started, start, starting] = useActionState(enableTwoFactorAction, {});
  const [confirmed, confirm, confirming] = useActionState(
    confirmTwoFactorAction,
    {},
  );

  if (!started.setup) {
    return (
      <form action={start} className="stack">
        <div className="field">
          <label htmlFor="password">Confirme sua senha</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        </div>
        {started.error && (
          <p className="field-error" role="alert">
            {started.error}
          </p>
        )}
        <button className="btn btn-cta" disabled={starting}>
          {starting ? "Aguarde…" : "Ativar verificação em duas etapas"}
        </button>
      </form>
    );
  }

  const { secret, uri, qr, backupCodes } = started.setup;
  return (
    <div className="stack">
      <ol className="stack steps">
        <li>
          Abra seu aplicativo autenticador e escaneie o QR code:
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG gerado no servidor, sem otimização */}
          <img
            className="qr"
            src={qr}
            width={200}
            height={200}
            alt="QR code para adicionar a Paster Stick ao aplicativo autenticador"
          />
          <details>
            <summary>Não consegue escanear?</summary>
            <p>Adicione uma conta manualmente com a chave:</p>
            <code className="code-box" data-testid="totp-secret">
              {secret.match(/.{1,4}/g)?.join(" ")}
            </code>
            <a href={uri}>Ou abra no aplicativo autenticador deste aparelho</a>
          </details>
        </li>
        <li>
          Guarde os códigos de recuperação em lugar seguro. Cada um funciona uma
          vez, se você perder o celular:
          <ul className="codes" aria-label="Códigos de recuperação">
            {backupCodes.map((backupCode) => (
              <li key={backupCode}>{backupCode}</li>
            ))}
          </ul>
        </li>
      </ol>
      <form action={confirm} className="stack">
        <input type="hidden" name="proximo" value={next} />
        <div className="field">
          <label htmlFor="code">Código de 6 dígitos</label>
          <input
            id="code"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            required
          />
        </div>
        {confirmed.error && (
          <p className="field-error" role="alert">
            {confirmed.error}
          </p>
        )}
        <button className="btn btn-cta" disabled={confirming}>
          {confirming ? "Aguarde…" : "Confirmar e concluir"}
        </button>
      </form>
    </div>
  );
}
