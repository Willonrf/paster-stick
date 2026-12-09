/**
 * Manda o arquivo do navegador direto ao storage pela URL assinada que a
 * Server Action devolve (o arquivo não passa pelo nosso servidor).
 */
export async function uploadDirect(
  file: File,
  request: (input: { contentType: string; size: number }) => Promise<
    | { key: string; url: string; headers: Record<string, string> }
    | {
        error: string;
      }
  >,
): Promise<{ key: string } | { error: string }> {
  const target = await request({ contentType: file.type, size: file.size });
  if ("error" in target) return target;
  const put = await fetch(target.url, {
    method: "PUT",
    headers: target.headers,
    body: file,
  }).catch(() => null);
  if (!put?.ok)
    return { error: "Não foi possível enviar o arquivo. Tente de novo." };
  return { key: target.key };
}
