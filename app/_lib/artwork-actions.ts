"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import {
  requestArtworkUpload,
  resubmitArtwork,
  submitArtwork,
} from "@/modules/curation";
import { getCurrentUser, type CurrentUser } from "@/modules/identity";

type Failure = { error: string };

/** Toda Server Action valida a sessão; regras do caso de uso viram mensagem. */
async function artistAction<T>(
  run: (user: CurrentUser) => Promise<T>,
): Promise<T | Failure> {
  const user = await getCurrentUser(await headers());
  if (!user) return { error: "Sua sessão expirou. Entre de novo." };
  try {
    return await run(user);
  } catch (error) {
    if (error instanceof Error) {
      if (error.name === "CurationError") return { error: error.message };
      if (error.name === "AccessDeniedError") {
        return { error: "Esta área é para artistas parceiros." };
      }
    }
    throw error;
  }
}

const uploadInput = z.object({
  contentType: z.string().max(100),
  size: z.number().int().positive(),
});

/** URL assinada para o navegador mandar o arquivo direto ao storage. */
export async function requestArtworkUploadAction(
  input: z.input<typeof uploadInput>,
): Promise<
  { key: string; url: string; headers: Record<string, string> } | Failure
> {
  const parsed = uploadInput.safeParse(input);
  if (!parsed.success) return { error: "Escolha o arquivo da arte." };
  return artistAction(async (user) => {
    const target = await requestArtworkUpload(user, parsed.data);
    return { key: target.key, url: target.url, headers: target.headers };
  });
}

/** Recorte do editor, na imagem já girada (pixels do PNG ou viewBox do SVG). */
const framing = z
  .object({
    x: z.number().finite(),
    y: z.number().finite(),
    width: z.number().finite().positive(),
    height: z.number().finite().positive(),
    outlineMm: z.number().finite().optional(),
    rotation: z.union([
      z.literal(0),
      z.literal(90),
      z.literal(180),
      z.literal(270),
    ]),
  })
  .nullable()
  .optional();

const terms = {
  fileKey: z.string().min(1).max(200),
  framing,
  authorshipDeclared: z.boolean(),
  licenseVersion: z.string().max(20),
};

const submitInput = z.object({
  title: z.string().max(200),
  description: z.string().max(2000),
  format: z.string().max(30),
  ...terms,
});

/** Primeiro envio; deu certo, vai para a página da arte. */
export async function submitArtworkAction(
  input: z.input<typeof submitInput>,
): Promise<Failure> {
  const parsed = submitInput.safeParse(input);
  if (!parsed.success) return { error: "Confira os dados da arte." };
  const result = await artistAction((user) => submitArtwork(user, parsed.data));
  if (typeof result !== "string") return result;
  revalidatePath("/creatorzone/artes");
  redirect(`/creatorzone/artes/${result}?enviada=1`);
}

const resubmitInput = z.object({
  artworkId: z.uuid(),
  version: z.number().int().positive(),
  ...terms,
});

/** Reenvio depois dos ajustes pedidos pela curadoria. */
export async function resubmitArtworkAction(
  input: z.input<typeof resubmitInput>,
): Promise<Failure> {
  const parsed = resubmitInput.safeParse(input);
  if (!parsed.success) return { error: "Confira os dados do reenvio." };
  const result = await artistAction((user) =>
    resubmitArtwork(user, parsed.data),
  );
  if (result) return result;
  revalidatePath("/creatorzone/artes");
  redirect(`/creatorzone/artes/${parsed.data.artworkId}?reenviada=1`);
}
