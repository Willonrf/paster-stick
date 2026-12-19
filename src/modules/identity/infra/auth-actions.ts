import { APIError } from "better-auth/api";
import type { Auth } from "./auth";
import { BREACHED_PASSWORD_MESSAGE } from "./breached-password";

export type ActionResult<T = undefined> =
  { ok: true; data: T } | { ok: false; error: string };

const ok = <T>(data: T): ActionResult<T> => ({ ok: true, data });

interface AuthApiError {
  statusCode: number;
  body?: { code?: string; message?: string };
}

/**
 * Reconhece o APIError do Better Auth pelo formato, não por instanceof: o proxy e
 * as páginas são bundles diferentes, cada um com a própria cópia da classe, e a
 * instância única do auth pode ter sido criada por qualquer um deles.
 */
export function isAuthApiError(error: unknown): error is AuthApiError {
  return (
    error instanceof APIError ||
    (error instanceof Error &&
      error.name === "APIError" &&
      typeof (error as Partial<AuthApiError>).statusCode === "number")
  );
}

/**
 * Traduz os erros do Better Auth para mensagens da interface (pt-BR);
 * `byCode` troca a mensagem de um código só nesta ação.
 */
export function authErrorMessage(
  error: unknown,
  fallback: string,
  byCode: Record<string, string> = {},
): string {
  if (!isAuthApiError(error)) throw error;
  const code = String(error.body?.code ?? "");
  if (byCode[code]) return byCode[code];
  if (code === "ACCOUNT_LOCKED" && error.body?.message) {
    return error.body.message;
  }
  if (error.statusCode === 429) {
    return "Muitas tentativas. Aguarde um minuto e tente de novo.";
  }
  if (code.startsWith("USER_ALREADY_EXISTS")) {
    return "Já existe uma conta com este e-mail. Entre ou peça um link de acesso.";
  }
  if (code === "PASSWORD_TOO_SHORT")
    return "A senha precisa ter ao menos 10 caracteres.";
  if (code === "PASSWORD_TOO_LONG")
    return "A senha pode ter no máximo 128 caracteres.";
  if (code === "INVALID_EMAIL") return "Informe um e-mail válido.";
  if (code === "EMAIL_ALREADY_VERIFIED")
    return "Seu e-mail já está confirmado.";
  if (code === "PASSWORD_COMPROMISED") return BREACHED_PASSWORD_MESSAGE;
  if (code === "CREDENTIAL_ACCOUNT_NOT_FOUND") {
    return "Sua conta ainda não tem senha (você entra pelo link de acesso). Crie uma em “Esqueci a senha”.";
  }
  if (code === "INVALID_TOKEN") {
    return "Este link é inválido ou já venceu. Peça um novo.";
  }
  return fallback;
}

async function attempt<T>(
  run: () => Promise<T>,
  fallback: string,
  byCode?: Record<string, string>,
): Promise<ActionResult<T>> {
  try {
    return ok(await run());
  } catch (error) {
    return { ok: false, error: authErrorMessage(error, fallback, byCode) };
  }
}

export function authActions(auth: Auth) {
  return {
    signUp: (
      headers: Headers,
      body: { name: string; email: string; password: string },
    ) =>
      attempt(async () => {
        // O link de confirmação do e-mail volta para a conta
        await auth.api.signUpEmail({
          headers,
          body: { ...body, callbackURL: "/conta?email=confirmado" },
        });
        return undefined;
      }, "Não foi possível criar a conta."),

    /** `twoFactor: true` quando o login ainda precisa do código do autenticador. */
    signIn: (headers: Headers, body: { email: string; password: string }) =>
      attempt(async () => {
        const result = await auth.api.signInEmail({ headers, body });
        return {
          twoFactor:
            "twoFactorRedirect" in result && result.twoFactorRedirect === true,
        };
      }, "E-mail ou senha incorretos."),

    requestMagicLink: (
      headers: Headers,
      body: { email: string; callbackURL: string },
    ) =>
      attempt(async () => {
        await auth.api.signInMagicLink({ headers, body });
        return undefined;
      }, "Não foi possível enviar o link agora."),

    verifyTotp: (headers: Headers, code: string) =>
      attempt(async () => {
        await auth.api.verifyTOTP({ headers, body: { code } });
        return undefined;
      }, "Código inválido ou expirado."),

    /** Primeiro passo do 2FA: devolve a URI do autenticador e os códigos de recuperação. */
    enableTwoFactor: (headers: Headers, password: string) =>
      attempt(async () => {
        const result = await auth.api.enableTwoFactor({
          headers,
          body: { password },
        });
        if (result.method !== "totp") throw new Error("2FA por TOTP esperado");
        return { totpURI: result.totpURI, backupCodes: result.backupCodes };
      }, "Senha incorreta."),

    /** Sempre "ok", exista ou não a conta (não revela quem tem cadastro). */
    requestPasswordReset: (headers: Headers, email: string) =>
      attempt(async () => {
        await auth.api.requestPasswordReset({ headers, body: { email } });
        return undefined;
      }, "Não foi possível enviar o link agora."),

    resetPassword: (
      headers: Headers,
      body: { token: string; newPassword: string },
    ) =>
      attempt(async () => {
        await auth.api.resetPassword({ headers, body });
        return undefined;
      }, "Não foi possível trocar a senha."),

    /**
     * Troca de senha com a conta aberta (AS2): pede a atual e encerra os
     * outros acessos; este aparelho continua conectado.
     */
    changePassword: (
      headers: Headers,
      body: { currentPassword: string; newPassword: string },
    ) =>
      attempt(
        async () => {
          await auth.api.changePassword({ headers, body });
          await auth.api.revokeOtherSessions({ headers });
          return undefined;
        },
        "Não foi possível trocar a senha.",
        { INVALID_PASSWORD: "A senha atual está incorreta." },
      ),

    /** Nome da conta (/conta/dados); os pedidos já feitos guardam o antigo. */
    updateName: (headers: Headers, name: string) =>
      attempt(async () => {
        await auth.api.updateUser({ headers, body: { name } });
        return undefined;
      }, "Não foi possível salvar o nome."),

    /**
     * Pede a troca do e-mail: o link vai para o endereço novo, e a conta só
     * muda quando ele for confirmado. E-mail já usado por outra conta recebe a
     * mesma resposta, sem envio (não revela quem tem cadastro).
     */
    changeEmail: (headers: Headers, newEmail: string) =>
      attempt(async () => {
        await auth.api.changeEmail({
          headers,
          body: { newEmail, callbackURL: "/conta/dados?email=alterado" },
        });
        return undefined;
      }, "Não foi possível pedir a troca agora."),

    /** Reenvia a confirmação para o e-mail da sessão. */
    sendVerificationEmail: (headers: Headers, email: string) =>
      attempt(async () => {
        await auth.api.sendVerificationEmail({
          headers,
          body: { email, callbackURL: "/conta?email=confirmado" },
        });
        return undefined;
      }, "Não foi possível enviar o e-mail agora."),

    signOut: async (headers: Headers) => {
      await auth.api.signOut({ headers });
    },
  };
}
