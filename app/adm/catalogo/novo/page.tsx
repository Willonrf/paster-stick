import type { Metadata } from "next";
import { FORMATS, listCategories, type StickerFormat } from "@/modules/catalog";
import { formatHint } from "../../../_lib/format-hints";
import { ProductForm } from "../product-form";
import { variantOptions } from "../options";

export const metadata: Metadata = { title: "Novo produto | Paster Stick" };

/** Dica da arte para cada formato: o formulário troca conforme a escolha. */
const formatHints = Object.fromEntries(
  FORMATS.map((format) => [format, formatHint(format)]),
) as Record<StickerFormat, string>;

export default async function NewProductPage() {
  const categories = await listCategories();
  return (
    <>
      <h1>Novo produto</h1>
      <p className="lead">
        O produto nasce como rascunho: envie a arte junto e publique quando
        estiver pronto.
      </p>
      <ProductForm
        product={null}
        categories={categories}
        formatHints={formatHints}
        {...variantOptions}
      />
    </>
  );
}
