"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { renderSVG } from "uqr";
import { z } from "zod";
import { auth, getCurrentUser } from "@/modules/identity";
import type { ActionState } from "../_components/action-form";
import { safeNext } from "./access";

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

export async function signOutAction() {
  await auth().signOut(await headers());
  redirect("/entrar");
}
