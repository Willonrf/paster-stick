"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { attachHouseArt } from "@/modules/catalog";
import { requestHouseArtUpload } from "@/modules/curation";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";
import { framingSchema } from "./framing-schema";
import { tooManyAttempts } from "./rate-limit";

type Failure = { error: string };

/** Sessão validada na própria action; regras dos módulos viram mensagem. */
async function adminAction<T>(
  run: (user: CurrentUser) => Promise<T>,
): Promise<T | Failure> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  try {
    return await run(user);
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "CurationError" || error.name === "CatalogError") {
        return { error: error.message };
      }
      if (error.name === "AccessDeniedError") {
        return { error: "Só a administração envia a arte dos produtos." };
      }
    }
    throw error;
  }
}

const uploadInput = z.object({
  contentType: z.string().max(100),
  size: z.number().int().positive(),
});

/** URL assinada para o navegador mandar a arte da casa direto ao storage. */
export async function requestHouseArtUploadAction(
  input: z.input<typeof uploadInput>,
): Promise<
  { key: string; url: string; headers: Record<string, string> } | Failure
> {
  const parsed = uploadInput.safeParse(input);
  if (!parsed.success) return { error: "Escolha o arquivo da arte." };
  return adminAction(async (user) => {
    const limited = await tooManyAttempts("upload", user.id);
    if (limited) return { error: limited };
    const target = await requestHouseArtUpload(user, parsed.data);
    return { key: target.key, url: target.url, headers: target.headers };
  });
}

const attachInput = z.object({
  productId: z.uuid(),
  fileKey: z.string().min(1).max(200),
  framing: framingSchema,
});

/** Confere a arte enviada e liga ao produto da casa. */
export async function attachHouseArtAction(
  input: z.input<typeof attachInput>,
): Promise<Failure | { ok: true }> {
  const parsed = attachInput.safeParse(input);
  if (!parsed.success) return { error: "Confira o arquivo da arte." };
  const { productId, ...rest } = parsed.data;
  const result = await adminAction((user) =>
    attachHouseArt(user, productId, {
      fileKey: rest.fileKey,
      framing: rest.framing ?? null,
    }),
  );
  if (typeof result !== "string") return result;
  revalidatePath(`/adm/catalogo/${productId}`);
  revalidatePath("/", "layout");
  return { ok: true };
}
