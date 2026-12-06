"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/modules/identity";
import {
  addQuantityTier,
  createCoupon,
  removeQuantityTier,
  setCouponActive,
  type CouponInput,
} from "@/modules/pricing";
import {
  normalizePostalCode,
  updateShippingSettings,
} from "@/modules/shipping";
import type { ActionState } from "../_components/action-form";
import { parsePercent, parseReais } from "./money-input";

/** Regra de preço/frete ou acesso vira mensagem; o resto sobe. */
function failure(error: unknown): ActionState {
  if (
    error instanceof Error &&
    ["PricingError", "ShippingError"].includes(error.name)
  ) {
    return { error: error.message };
  }
  if (error instanceof Error && error.name === "AccessDeniedError") {
    return { error: "Você não tem permissão para esta ação." };
  }
  throw error;
}

/** Toda Server Action valida a sessão: o proxy pode não cobrir a rota em que ela roda. */
async function currentAdmin(path: string) {
  const user = await getCurrentUser(await headers());
  if (!user) redirect(`/entrar?proximo=${encodeURIComponent(path)}`);
  return user;
}

async function run(
  path: string,
  change: () => Promise<unknown>,
  message: string,
) {
  try {
    await change();
  } catch (error) {
    return failure(error);
  }
  revalidatePath(path);
  revalidatePath("/clientzone", "layout");
  return { message };
}

const text = (form: FormData, name: string) =>
  String(form.get(name) ?? "").trim();

export async function addTierAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin("/adm/descontos");
  const minQuantity = z.coerce
    .number()
    .int()
    .safeParse(text(form, "minQuantity"));
  const percentBps = parsePercent(text(form, "percent"));
  if (!minQuantity.success) return { error: "Informe a quantidade mínima." };
  if (percentBps === null)
    return { error: "Informe o desconto, como 10 ou 12,5." };
  return run(
    "/adm/descontos",
    () => addQuantityTier(actor, { minQuantity: minQuantity.data, percentBps }),
    "Faixa adicionada.",
  );
}

export async function removeTierAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin("/adm/descontos");
  const minQuantity = z.coerce
    .number()
    .int()
    .safeParse(text(form, "minQuantity"));
  if (!minQuantity.success) return { error: "Faixa inválida." };
  return run(
    "/adm/descontos",
    () => removeQuantityTier(actor, minQuantity.data),
    "Faixa removida.",
  );
}

/** Data do formulário (AAAA-MM-DD) no horário de Brasília; fim vale o dia inteiro. */
function dateField(raw: string, endOfDay: boolean): Date | null | "invalid" {
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return "invalid";
  const date = new Date(`${raw}T00:00:00-03:00`);
  if (Number.isNaN(date.getTime())) return "invalid";
  if (endOfDay) date.setUTCDate(date.getUTCDate() + 1);
  return date;
}

const optionalCount = (raw: string) =>
  raw === "" ? null : /^\d{1,6}$/.test(raw) ? Number(raw) : "invalid";

export async function createCouponAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin("/adm/descontos");
  const kind = text(form, "kind") === "FIXO" ? "FIXO" : "PERCENTUAL";
  const value =
    kind === "FIXO"
      ? parseReais(text(form, "value"))
      : parsePercent(text(form, "value"));
  if (value === null) {
    return {
      error:
        kind === "FIXO"
          ? "Informe o valor do desconto, como 10,00."
          : "Informe o percentual, como 10 ou 12,5.",
    };
  }
  const minRaw = text(form, "minSubtotal");
  const minSubtotalCents = minRaw ? parseReais(minRaw) : null;
  if (minRaw && minSubtotalCents === null) {
    return { error: "Valor mínimo inválido. Use valores como 50,00." };
  }
  const maxUses = optionalCount(text(form, "maxUses"));
  const maxUsesPerCustomer = optionalCount(text(form, "maxUsesPerCustomer"));
  const startsAt = dateField(text(form, "startsAt"), false);
  const endsAt = dateField(text(form, "endsAt"), true);
  if (maxUses === "invalid" || maxUsesPerCustomer === "invalid") {
    return { error: "Os limites de uso devem ser números inteiros." };
  }
  if (startsAt === "invalid" || endsAt === "invalid") {
    return { error: "Datas de validade inválidas." };
  }
  const input: CouponInput = {
    code: text(form, "code"),
    kind,
    value,
    startsAt,
    endsAt,
    maxUses,
    maxUsesPerCustomer,
    minSubtotalCents,
    combinable: form.get("combinable") === "on",
  };
  return run(
    "/adm/descontos",
    () => createCoupon(actor, input),
    "Cupom criado.",
  );
}

export async function toggleCouponAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin("/adm/descontos");
  const id = z.uuid().safeParse(text(form, "id"));
  if (!id.success) return { error: "Cupom inválido." };
  const active = text(form, "active") === "true";
  return run(
    "/adm/descontos",
    () => setCouponActive(actor, id.data, active),
    active ? "Cupom ativado." : "Cupom desativado.",
  );
}

export async function updateShippingSettingsAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin("/adm/frete");
  const rawCep = text(form, "originPostalCode");
  const originPostalCode = rawCep ? normalizePostalCode(rawCep) : null;
  if (rawCep && !originPostalCode) {
    return { error: "CEP de origem inválido." };
  }
  const rawMin = text(form, "freeShippingMin");
  const freeShippingMinCents = rawMin ? parseReais(rawMin) : null;
  if (rawMin && freeShippingMinCents === null) {
    return {
      error: "Valor do frete grátis inválido. Use valores como 150,00.",
    };
  }
  return run(
    "/adm/frete",
    () =>
      updateShippingSettings(actor, { originPostalCode, freeShippingMinCents }),
    "Configurações de frete salvas.",
  );
}
