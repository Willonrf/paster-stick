"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  MATERIALS,
  MATERIAL_LABELS,
  SIZES,
  FORMATS,
  SIZE_LABELS,
  CATEGORY_DESCRIPTION_MAX,
  createCategory,
  createProduct,
  publishProduct,
  unpublishProduct,
  updateCatalogSettings,
  updateCategoryPage,
  updateProduct,
  type ProductInput,
} from "@/modules/catalog";
import { getCurrentUser } from "@/modules/identity";
import type { ActionState } from "../_components/action-form";
import { framingSchema } from "./framing-schema";
import { variantField } from "./product-form";

export interface ProductFormState extends ActionState {
  /** Valores enviados, para o formulário não perder o que foi digitado no erro. */
  values?: Record<string, string>;
}

/** Erros esperados (regra de negócio ou acesso) viram mensagem; o resto sobe. */
function failure(error: unknown): string {
  if (
    error instanceof Error &&
    (error.name === "CatalogError" || error.name === "CurationError")
  ) {
    return error.message;
  }
  if (error instanceof Error && error.name === "AccessDeniedError") {
    return "Você não tem permissão para alterar o catálogo.";
  }
  throw error;
}

/** Toda Server Action valida a sessão: o proxy pode não cobrir a rota em que ela roda. */
async function currentAdmin() {
  const user = await getCurrentUser(await headers());
  if (!user) redirect("/entrar?proximo=%2Fadm%2Fcatalogo");
  return user;
}

const priceField = z
  .string()
  .trim()
  .regex(/^\d{1,4}([.,]\d{1,2})?$/, "Use valores como 12,90.");

const productFields = z.object({
  name: z.string().trim().min(2, "Informe o nome do produto.").max(120),
  description: z.string().trim().max(2000),
  categoryId: z.union([z.literal(""), z.uuid()]),
  format: z.enum(FORMATS, { error: "Escolha o formato do adesivo." }),
  featured: z.literal("on").optional(),
});

/** Lê o formulário do produto: campos simples + grade tamanho × material. */
function parseProductForm(form: FormData): ProductInput | string {
  const values = Object.fromEntries(form) as Record<string, string>;
  const base = productFields.safeParse(values);
  if (!base.success) return base.error.issues[0].message;

  const variants: ProductInput["variants"] = [];
  for (const size of SIZES) {
    for (const material of MATERIALS) {
      const raw = values[variantField("preco", size, material)] ?? "";
      if (!raw.trim()) continue;
      const price = priceField.safeParse(raw);
      if (!price.success) {
        return `Preço inválido em ${SIZE_LABELS[size]}, ${MATERIAL_LABELS[material]}: ${price.error.issues[0].message}`;
      }
      variants.push({
        size,
        material,
        priceCents: Math.round(Number(price.data.replace(",", ".")) * 100),
        active: values[variantField("ativa", size, material)] === "on",
      });
    }
  }
  if (variants.length === 0) {
    return "Informe o preço de ao menos uma variante.";
  }
  return {
    name: base.data.name,
    description: base.data.description,
    categoryId: base.data.categoryId || null,
    format: base.data.format,
    featured: base.data.featured === "on",
    variants,
  };
}

/**
 * Arte do produto novo (L7): a chave do arquivo que o navegador já mandou ao
 * storage e o enquadramento em JSON. Sem chave, o produto nasce sem arte.
 */
function parseArt(key: string | undefined, framing: string | undefined) {
  if (!key) return null;
  const parsed = z
    .object({ fileKey: z.string().min(1).max(200), framing: framingSchema })
    .safeParse({ fileKey: key, framing: parseJson(framing) });
  if (!parsed.success) return "invalid" as const;
  return { fileKey: parsed.data.fileKey, framing: parsed.data.framing ?? null };
}

function parseJson(raw: string | undefined): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return "inválido"; // reprovado pelo schema
  }
}

const revalidateCatalog = () => {
  revalidatePath("/adm/catalogo", "layout");
  revalidatePath("/", "layout");
};

export async function saveProductAction(
  _: ProductFormState,
  form: FormData,
): Promise<ProductFormState> {
  const actor = await currentAdmin();
  // O campo do arquivo (vazio) não volta à tela: a arte já foi ao storage
  const { arteKey, arteEnquadramento, arquivo, ...values } = Object.fromEntries(
    form,
  ) as Record<string, string>;
  void arquivo;
  const input = parseProductForm(form);
  if (typeof input === "string") return { error: input, values };
  const art = parseArt(arteKey, arteEnquadramento);
  if (art === "invalid") return { error: "Envie a arte de novo.", values };

  const id = z.uuid().safeParse(values.id);
  let productId: string;
  try {
    if (id.success) {
      await updateProduct(actor, id.data, input);
      productId = id.data;
    } else {
      productId = await createProduct(actor, input, art ?? undefined);
    }
  } catch (error) {
    return { error: failure(error), values };
  }
  revalidateCatalog();
  if (!id.success) redirect(`/adm/catalogo/${productId}?criado=1`);
  return { message: "Alterações salvas.", values };
}

export async function changeProductStatusAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin();
  const input = z
    .object({ id: z.uuid(), status: z.enum(["publicar", "despublicar"]) })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: "Requisição inválida." };
  try {
    if (input.data.status === "publicar") {
      await publishProduct(actor, input.data.id);
    } else {
      await unpublishProduct(actor, input.data.id);
    }
  } catch (error) {
    return { error: failure(error) };
  }
  revalidateCatalog();
  return {
    message:
      input.data.status === "publicar"
        ? "Produto publicado: já aparece na loja."
        : "Produto despublicado: saiu da loja.",
  };
}

export async function createCategoryAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin();
  const input = z
    .object({ name: z.string().trim().min(2, "Informe o nome.").max(60) })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  try {
    await createCategory(actor, input.data.name);
  } catch (error) {
    return { error: failure(error) };
  }
  revalidateCatalog();
  return { message: `Categoria "${input.data.name}" criada.` };
}

export async function updateCategoryPageAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin();
  const input = z
    .object({
      id: z.uuid(),
      heading: z.string().max(80, "Título com até 80 caracteres."),
      description: z
        .string()
        .max(
          CATEGORY_DESCRIPTION_MAX,
          `Introdução com até ${CATEGORY_DESCRIPTION_MAX} caracteres.`,
        ),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  const { id, ...page } = input.data;
  try {
    await updateCategoryPage(actor, id, page);
  } catch (error) {
    return { error: failure(error) };
  }
  revalidateCatalog();
  return { message: "Página da categoria salva." };
}

export async function updateSettingsAction(
  _: ActionState,
  form: FormData,
): Promise<ActionState> {
  const actor = await currentAdmin();
  const days = (label: string) =>
    z.coerce
      .number({ error: `Informe ${label}.` })
      .int("Use números inteiros.");
  const input = z
    .object({
      productionDays: days("o prazo de produção"),
      newBadgeDays: days("os dias do selo Novo"),
      bestSellerCount: days("a quantidade de Mais Vendidos"),
    })
    .safeParse(Object.fromEntries(form));
  if (!input.success) return { error: input.error.issues[0].message };
  try {
    await updateCatalogSettings(actor, input.data);
  } catch (error) {
    return { error: failure(error) };
  }
  revalidateCatalog();
  return { message: "Configurações salvas." };
}
