import { listProductsForFeed } from "@/modules/catalog";
import { merchantFeed } from "../../_lib/merchant-feed";

// Lê o banco a cada pedido (o Merchant Center busca o feed periodicamente)
export const dynamic = "force-dynamic";

/** Feed de produtos para o Google Merchant Center (listagens gratuitas). */
export async function GET() {
  return new Response(merchantFeed(await listProductsForFeed()), {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=0, s-maxage=3600",
    },
  });
}
