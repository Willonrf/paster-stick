"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { renderSVG } from "uqr";
import { z } from "zod";
import {
  auth,
  getCurrentUser,
  signOutMyDevice,
  signOutMyOtherDevices,
} from "@/modules/identity";
import type { ActionState } from "../_components/action-form";
import { safeNext } from "./access";
import { tooManyAttempts } from "./rate-limit";

export interface FormState extends ActionState {
  /** Preenchido ao iniciar o 2FA: chave para o app autenticador e códigos de recuperação. */
  setup?: { secret: string; uri: string; qr: string; backupCodes: string[] };
}

const email = z.email("Informe um e-mail válido.").trim().toLowerCase();
const password = z
  .string()
  .min(10, "A senha precisa ter ao menos 10 caracteres.")
  .max(128, "A senha pode ter no máximo 128 caracteres.");
const code = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "Informe os 6 dígitos do aplicativo autenticador.");

/** E-mail com link: limite por IP e por destinatário. */
async function emailLimit(address: string) {
  return (
    (await tooManyAttempts("email-ip")) ??
    (await tooManyAttempts("email-destino", address))
  );
}

function parse<T extends z.ZodType>(schema: T, data: FormData) {
  const result = schema.safeParse(Object.fromEntries(data));
  return result.success
    ? { data: result.data as z.infer<T> }
    : { error: result.error.issues[0].message };
}

export async function signUpAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const input = parse(
    z.object({
      name: z.string().trim().min(2, "Informe seu nome.").max(100),
      email,
      password,
      proximo: z.string().optional(),
    }),
    form,
  );
  if (input.error) return { error: input.error };
  const limited = await tooManyAttempts("cadastro");
  if (limited) return { error: limited };
  const { proximo, ...body } = input.data!;
  const result = await auth().signUp(await headers(), body);
  if (!result.ok) return { error: result.error };
  redirect(safeNext(proximo));
}

export async function signInAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const input = parse(
    z.object({
      email,
      password: z.string().min(1, "Informe a senha."),
      proximo: z.string().optional(),
    }),
    form,
  );
  if (input.error) return { error: input.error };
  const limited = await tooManyAttempts("login");
  if (limited) return { error: limited };
  const { proximo, ...body } = input.data!;
  const result = await auth().signIn(await headers(), body);
  if (!result.ok) return { error: result.error };
  const next = safeNext(proximo);
  if (result.data.twoFactor) {
    redirect(`/entrar/verificar?proximo=${encodeURIComponent(next)}`);
  }
  redirect(next);
}

export async function magicLinkAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const input = parse(
    z.object({ email, proximo: z.string().optional() }),
    form,
  );
  if (input.error) return { error: input.error };
  const limited = await emailLimit(input.data!.email);
  if (limited) return { error: limited };
  const result = await auth().requestMagicLink(await headers(), {
    email: input.data!.email,
    callbackURL: safeNext(input.data!.proximo),
  });
  if (!result.ok) return { error: result.error };
  return {
    message: "Se houver uma conta com este e-mail, enviamos um link de acesso.",
  };
}

export async function verifyCodeAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const input = parse(z.object({ code, proximo: z.string().optional() }), form);
  if (input.error) return { error: input.error };
  const limited = await tooManyAttempts("login");
  if (limited) return { error: limited };
  const result = await auth().verifyTotp(await headers(), input.data!.code);
  if (!result.ok) return { error: result.error };
  redirect(safeNext(input.data!.proximo));
}

export async function enableTwoFactorAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  if (!(await getCurrentUser(await headers()))) redirect("/entrar");
  const input = parse(
    z.object({ password: z.string().min(1, "Informe a senha.") }),
    form,
  );
  if (input.error) return { error: input.error };
  const result = await auth().enableTwoFactor(
    await headers(),
    input.data!.password,
  );
  if (!result.ok) return { error: result.error };
  const uri = result.data.totpURI;
  const secret = new URL(uri).searchParams.get("secret") ?? "";
  // QR code gerado no servidor: o segredo não passa por serviço externo
  const svg = renderSVG(uri, { blackColor: "#1E1B2E", border: 2 });
  return {
    setup: {
      secret,
      uri,
      qr: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`,
      backupCodes: result.data.backupCodes,
    },
  };
}

export async function confirmTwoFactorAction(
  state: FormState,
  form: FormData,
): Promise<FormState> {
  if (!(await getCurrentUser(await headers()))) redirect("/entrar");
  const input = parse(z.object({ code, proximo: z.string().optional() }), form);
  if (input.error) return { ...state, error: input.error };
  const result = await auth().verifyTotp(await headers(), input.data!.code);
  if (!result.ok) return { ...state, error: result.error };
  redirect(safeNext(input.data!.proximo));
}

const RESET_SENT =
  "Se houver uma conta com este e-mail, enviamos um link para criar uma senha nova. Ele vale por 30 minutos.";

export async function requestPasswordResetAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const input = parse(z.object({ email }), form);
  if (input.error) return { error: input.error };
  const limited = await emailLimit(input.data!.email);
  if (limited) return { error: limited };
  const result = await auth().requestPasswordReset(
    await headers(),
    input.data!.email,
  );
  if (!result.ok) return { error: result.error };
  return { message: RESET_SENT };
}

export async function resetPasswordAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const input = parse(
    z
      .object({
        token: z.string().min(1, "Link inválido. Peça um novo."),
        password,
        confirm: z.string(),
      })
      .refine((data) => data.password === data.confirm, {
        message: "As duas senhas precisam ser iguais.",
      }),
    form,
  );
  if (input.error) return { error: input.error };
  const limited = await tooManyAttempts("nova-senha");
  if (limited) return { error: limited };
  const result = await auth().resetPassword(await headers(), {
    token: input.data!.token,
    newPassword: input.data!.password,
  });
  if (!result.ok) return { error: result.error };
  redirect("/entrar?senha=redefinida");
}

const SECURITY_PAGE = "/conta/seguranca";

/** Troca de senha com a conta aberta (AS2): os outros aparelhos saem. */
export async function changePasswordAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const user = await getCurrentUser(await headers());
  if (!user) redirect("/entrar");
  const input = parse(
    z
      .object({
        currentPassword: z.string().min(1, "Informe a senha atual."),
        password,
        confirm: z.string(),
      })
      .refine((data) => data.password === data.confirm, {
        message: "As duas senhas novas precisam ser iguais.",
      }),
    form,
  );
  if (input.error) return { error: input.error };
  // A senha atual é conferida: sem limite, seria um jeito de adivinhá-la
  const limited = await tooManyAttempts("nova-senha", user.id);
  if (limited) return { error: limited };
  const result = await auth().changePassword(await headers(), {
    currentPassword: input.data!.currentPassword,
    newPassword: input.data!.password,
  });
  if (!result.ok) return { error: result.error };
  revalidatePath(SECURITY_PAGE);
  return {
    message:
      "Senha trocada. Os outros aparelhos foram desconectados; este continua conectado.",
  };
}

/** Encerra um acesso da própria conta em outro aparelho (AS4). */
export async function signOutDeviceAction(form: FormData) {
  if (!(await getCurrentUser(await headers()))) redirect("/entrar");
  const id = z.uuid().safeParse(form.get("id"));
  if (id.success) await signOutMyDevice(await headers(), id.data);
  revalidatePath(SECURITY_PAGE);
}

/** "Sair dos outros aparelhos" (AS4). */
export async function signOutOtherDevicesAction() {
  if (!(await getCurrentUser(await headers()))) redirect("/entrar");
  await signOutMyOtherDevices(await headers());
  revalidatePath(SECURITY_PAGE);
}

export async function resendVerificationAction(): Promise<FormState> {
  const user = await getCurrentUser(await headers());
  if (!user) redirect("/entrar");
  if (user.emailVerified) return { message: "Seu e-mail já está confirmado." };
  const limited = await emailLimit(user.email);
  if (limited) return { error: limited };
  const result = await auth().sendVerificationEmail(
    await headers(),
    user.email,
  );
  if (!result.ok) return { error: result.error };
  return {
    message: `Enviamos um novo link para ${user.email}. Ele vale por 24 horas.`,
  };
}

export async function signOutAction() {
  await auth().signOut(await headers());
  redirect("/entrar");
}
