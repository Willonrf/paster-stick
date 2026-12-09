import { redirect } from "next/navigation";

/**
 * Ação sensível com login antigo (ReauthenticationRequiredError): manda
 * entrar de novo (senha + 2FA) e voltar para a mesma tela. Outros erros sobem.
 */
export function redirectIfReauthRequired(error: unknown, returnTo: string) {
  if (
    error instanceof Error &&
    error.name === "ReauthenticationRequiredError"
  ) {
    redirect(`/entrar?reautenticar=1&proximo=${encodeURIComponent(returnTo)}`);
  }
}
