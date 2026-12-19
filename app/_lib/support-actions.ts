"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import {
  MESSAGE_MAX,
  addTicketNote,
  assumeTicket,
  closeTicket,
  formatProtocol,
  openTicket,
  parseProtocol,
  replyToMyTicket,
  replyToTicket,
  type WithdrawalHint,
} from "@/modules/support";
import type { ActionState } from "../_components/action-form";
import { tooManyAttempts } from "./rate-limit";

export interface OpenTicketState extends ActionState {
  protocol?: string;
  email?: string;
  withdrawal?: WithdrawalHint | null;
}

const optional = (value: FormDataEntryValue | null) =>
  typeof value === "string" && value.trim() !== "" ? value : undefined;

const openForm = z.object({
  name: z.string().max(100).optional(),
  email: z.string().max(254).optional(),
  subject: z.string().max(30),
  orderId: z.uuid("Pedido não encontrado.").optional(),
  message: z.string().max(MESSAGE_MAX + 100),
});

/** Regra do caso de uso vira mensagem; permissão negada também. */
function known(error: unknown): string | null {
  if (error instanceof Error) {
    if (error.name === "SupportError") return error.message;
    if (error.name === "AccessDeniedError") {
      return "Você não tem permissão para esta ação.";
    }
  }
  return null;
}

/**
 * Central de atendimento (L1): abre o chamado, com ou sem conta. Anti-spam
 * (L-c): o campo-armadilha "site" (escondido, só robô preenche), limite por
 * IP e por conta ou e-mail de destino.
 */
export async function openTicketAction(
  _: OpenTicketState,
  form: FormData,
): Promise<OpenTicketState> {
  const user = await getCurrentUser(await headers());
  // Robô: responde como se tivesse dado certo, sem abrir nem enviar nada
  if (optional(form.get("site"))) {
    return { message: "Recebemos a sua mensagem." };
  }
  const parsed = openForm.safeParse({
    name: optional(form.get("name")),
    email: optional(form.get("email")),
    subject: form.get("subject") ?? "",
    orderId: optional(form.get("orderId")),
    message: form.get("message") ?? "",
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const limited =
    (await tooManyAttempts("atendimento")) ??
    (await tooManyAttempts(
      "atendimento",
      user
        ? `conta:${user.id}`
        : `para:${(parsed.data.email ?? "").trim().toLowerCase()}`,
    ));
  if (limited) return { error: limited };
  try {
    const opened = await openTicket(user, parsed.data);
    if (user) revalidatePath("/conta/atendimento");
    return {
      protocol: formatProtocol(opened.number),
      email: opened.email,
      withdrawal: opened.withdrawal,
    };
  } catch (error) {
    const message = known(error);
    if (message) return { error: message };
    throw error;
  }
}

const ticketMessage = z.object({
  protocol: z.string().max(20),
  message: z.string().max(MESSAGE_MAX + 100),
});

/** Lê o protocolo e a mensagem do formulário. */
function readMessage(form: FormData) {
  const parsed = ticketMessage.safeParse({
    protocol: form.get("protocol") ?? "",
    message: form.get("message") ?? "",
  });
  const number = parsed.success ? parseProtocol(parsed.data.protocol) : null;
  return parsed.success && number
    ? { number, message: parsed.data.message }
    : null;
}

/** O cliente responde o próprio chamado. */
export async function replyMyTicketAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const input = readMessage(form);
  if (!input) return { error: "Chamado não encontrado." };
  const limited = await tooManyAttempts("atendimento", `conta:${user.id}`);
  if (limited) return { error: limited };
  try {
    await replyToMyTicket(user, input.number, input.message);
  } catch (error) {
    const message = known(error);
    if (message) return { error: message };
    throw error;
  }
  revalidatePath(`/conta/atendimento/A${input.number}`);
  return { message: "Mensagem enviada. A equipe responde em até 5 dias." };
}

/** Ação da equipe num chamado; recarrega a fila e o chamado. */
async function staffAction(
  form: FormData,
  run: (user: CurrentUser, number: number, message: string) => Promise<void>,
  done: string,
  needsMessage: boolean,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  const input = needsMessage
    ? readMessage(form)
    : (() => {
        const number = parseProtocol(String(form.get("protocol") ?? ""));
        return number ? { number, message: "" } : null;
      })();
  if (!input) return { error: "Chamado não encontrado." };
  try {
    await run(user, input.number, input.message);
  } catch (error) {
    const message = known(error);
    if (message) return { error: message };
    throw error;
  }
  revalidatePath("/adm/atendimento", "layout");
  return { message: done };
}

export async function staffReplyAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return staffAction(
    form,
    replyToTicket,
    "Resposta enviada ao cliente por e-mail.",
    true,
  );
}

export async function staffNoteAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return staffAction(form, addTicketNote, "Nota interna salva.", true);
}

export async function assumeTicketAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return staffAction(
    form,
    (user, number) => assumeTicket(user, number),
    "Chamado em atendimento.",
    false,
  );
}

export async function closeTicketAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return staffAction(
    form,
    (user, number) => closeTicket(user, number),
    "Chamado encerrado.",
    false,
  );
}
