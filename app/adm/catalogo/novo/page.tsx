import type { Metadata } from "next";
import { listCategories } from "@/modules/catalog";
import { ProductForm } from "../product-form";
import { variantOptions } from "../options";

export const metadata: Metadata = { title: "Novo produto | Paster Stick" };

export default async function NewProductPage() {
  const categories = await listCategories();
  return (
    <>
      <h1>Novo produto</h1>
      <p className="lead">
        O produto nasce como rascunho: publique quando estiver pronto.
      </p>
      <ProductForm product={null} categories={categories} {...variantOptions} />
    </>
  );
}
