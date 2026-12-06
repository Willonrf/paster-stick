import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  PRODUCT_STATUS_LABELS,
  getProductForAdmin,
  listCategories,
} from "@/modules/catalog";
import { getCurrentUser } from "@/modules/identity";
import { ActionForm } from "../../../_components/action-form";
import { changeProductStatusAction } from "../../../_lib/catalog-actions";
import { ProductForm } from "../product-form";
import { variantOptions } from "../options";

export const metadata: Metadata = { title: "Editar produto | Paster Stick" };

export default async function EditProductPage({
  params,
  searchParams,
}: PageProps<"/adm/catalogo/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = (await getCurrentUser(await headers()))!;
  const [product, categories] = await Promise.all([
    getProductForAdmin(user, id),
    listCategories(),
  ]);
  if (!product) notFound();
  const created = (await searchParams).criado === "1";
  const published = product.status === "PUBLICADO";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{product.name}</h1>
          <p className="muted">
            <span className={`status status-${product.status.toLowerCase()}`}>
              {PRODUCT_STATUS_LABELS[product.status]}
            </span>{" "}
            · /{product.slug}
          </p>
        </div>
        {published && (
          <Link href={`/clientzone/produtos/${product.slug}`}>Ver na loja</Link>
        )}
      </div>
      {created && (
        <p className="alert" role="status">
          Produto criado como rascunho.
        </p>
      )}

      <section className="card stack" aria-labelledby="publicacao">
        <h2 id="publicacao">Publicação</h2>
        <p>
          {published
            ? "Visível na loja. Despublique para tirar da vitrine e da busca."
            : "Fora da loja. Publique para aparecer na vitrine e na busca."}
        </p>
        <ActionForm
          action={changeProductStatusAction}
          submitLabel={published ? "Despublicar" : "Publicar na loja"}
          variant="outline"
        >
          <input type="hidden" name="id" value={product.id} />
          <input
            type="hidden"
            name="status"
            value={published ? "despublicar" : "publicar"}
          />
        </ActionForm>
      </section>

      <ProductForm
        product={product}
        categories={categories}
        {...variantOptions}
      />
    </>
  );
}
