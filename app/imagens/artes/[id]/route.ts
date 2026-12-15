import { getArtworkShowcase } from "@/modules/curation";

/**
 * Imagem de vitrine da arte aprovada (WebP com a marca d'água, D5), pública
 * para a loja, o Open Graph e o feed. O arquivo de impressão nunca sai daqui.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/imagens/artes/[id]">,
) {
  const { id } = await params;
  const image = await getArtworkShowcase(id);
  if (!image) return new Response("Imagem não encontrada", { status: 404 });
  return new Response(Buffer.from(image.bytes), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "public, max-age=3600, stale-while-revalidate=86400",
      "Last-Modified": image.updatedAt.toUTCString(),
      "X-Content-Type-Options": "nosniff",
    },
  });
}
