import { getCurrentUser } from "@/modules/identity";
import { readPrintBatchFile } from "@/modules/production";

/**
 * PDF de impressão e arquivos de corte do lote, só para a equipe. Servidos
 * pelo próprio site para a tela do lote imprimir o PDF num iframe.
 */
export async function GET(
  request: Request,
  { params }: RouteContext<"/adm/producao/lotes/[id]/arquivos/[nome]">,
) {
  const user = await getCurrentUser(request.headers);
  if (!user) return new Response("Não autorizado", { status: 401 });
  const { id, nome } = await params;
  let file: Awaited<ReturnType<typeof readPrintBatchFile>>;
  try {
    file = await readPrintBatchFile(user, id, nome);
  } catch (error) {
    if (error instanceof Error && error.name === "AccessDeniedError") {
      return new Response("Acesso negado", { status: 403 });
    }
    if (error instanceof Error && error.name === "ProductionError") file = null;
    else throw error;
  }
  if (!file) return new Response("Não encontrado", { status: 404 });
  return new Response(new Uint8Array(file.bytes), {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `${file.contentType === "application/pdf" ? "inline" : "attachment"}; filename="${file.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
