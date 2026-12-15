"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import {
  STAGES,
  advancePrintBatch,
  advancePrintJob,
  assemblePrintBatch,
  failPrintJob,
  updateSheetMargins,
} from "@/modules/production";
import type { ActionState } from "../_components/action-form";

const moveFields = z.object({
  jobId: z.uuid(),
  version: z.coerce.number().int().min(1),
});

/** Sessão validada na própria action; o caso de uso confere o papel. */
async function run(
  form: FormData,
  action: (
    user: CurrentUser,
    values: Record<string, string>,
  ) => Promise<string | void>,
): Promise<ActionState> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  try {
    const message = await action(
      user,
      Object.fromEntries(form) as Record<string, string>,
    );
    revalidatePath("/adm/producao");
    revalidatePath("/adm/pedidos", "layout");
    return message ? { message } : {};
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "ProductionError") return { error: error.message };
      if (error.name === "AccessDeniedError") {
        return { error: "Você não tem permissão para mover a produção." };
      }
    }
    throw error;
  }
}

const advanceFields = moveFields.extend({ to: z.enum(STAGES) });

export async function advancePrintJobAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user, values) => {
    const input = advanceFields.safeParse(values);
    if (!input.success) throw invalid();
    await advancePrintJob(user, input.data);
  });
}

const failFields = moveFields.extend({
  reason: z
    .string()
    .trim()
    .max(300, "Motivo muito longo (até 300 caracteres)."),
});

export async function failPrintJobAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user, values) => {
    const input = failFields.safeParse(values);
    if (!input.success) {
      const error = new Error(input.error.issues[0].message);
      error.name = "ProductionError";
      throw error;
    }
    await failPrintJob(user, input.data);
    return "Falha registrada; o item voltou para a fila.";
  });
}

const batchItems = z.array(z.uuid()).min(1).max(100);

/** Monta o lote com os itens da prévia e abre a página dele. */
export async function assemblePrintBatchAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  let batchId: string | null = null;
  const state = await run(form, async (user) => {
    const items = batchItems.safeParse(form.getAll("item"));
    if (!items.success) throw invalid();
    batchId = (await assemblePrintBatch(user, items.data)).id;
  });
  if (batchId) redirect(`/adm/producao/lotes/${batchId}`);
  return state;
}

const batchFields = z.object({
  batchId: z.uuid(),
  version: z.coerce.number().int().min(1),
});

/** Próximo status do lote (move os itens dele). */
export async function advancePrintBatchAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user, values) => {
    const input = batchFields.safeParse(values);
    if (!input.success) throw invalid();
    const { label } = await advancePrintBatch(user, {
      id: input.data.batchId,
      version: input.data.version,
    });
    revalidatePath(`/adm/producao/lotes/${input.data.batchId}`);
    return `Lote ${label.toLowerCase()}.`;
  });
}

function invalid() {
  const error = new Error("Item inválido. Recarregue o quadro.");
  error.name = "ProductionError";
  return error;
}

/** "18", "18,5" ou "18.5" mm. */
const mm = z
  .string()
  .trim()
  .transform((v) => Number(v.replace(",", ".")))
  .pipe(z.number().finite());

const sheetFields = z.object({
  left: mm,
  top: mm,
  right: mm,
  bottom: mm,
  gap: mm,
});

/** Margens da folha de impressão (/adm/producao/folha, só ADMIN). */
export async function updateSheetMarginsAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  return run(form, async (user, values) => {
    const input = sheetFields.safeParse(values);
    if (!input.success) {
      const error = new Error("Informe as medidas em mm, como 18 ou 18,5.");
      error.name = "ProductionError";
      throw error;
    }
    await updateSheetMargins(user, input.data);
    return "Folha salva. Vale para os próximos lotes.";
  });
}
