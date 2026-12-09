import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  CATEGORY_DESCRIPTION_MAX,
  categoryHeading,
  getCategoryForAdmin,
} from "@/modules/catalog";
import { getCurrentUser } from "@/modules/identity";
import { ActionForm } from "../../../../_components/action-form";
import { updateCategoryPageAction } from "../../../../_lib/catalog-actions";

export const metadata: Metadata = {
  title: "Página da categoria | Paster Stick",
};

/** Título e introdução da página /categorias/[slug] (texto para os buscadores). */
export default async function CategoryEditPage({
  params,
}: PageProps<"/adm/catalogo/categorias/[id]">) {
  // O layout do /adm/catalogo já exige ADMIN; o caso de uso confere de novo
  const user = (await getCurrentUser(await headers()))!;
  const category = await getCategoryForAdmin(user, (await params).id);
  if (!category) notFound();
  return (
    <>
      <nav aria-label="Navegação estrutural" className="breadcrumb">
        <Link href="/adm/catalogo/categorias">Categorias</Link>
      </nav>
      <h1>{category.name}</h1>
      <p className="muted">
        Página na loja:{" "}
        <Link href={`/categorias/${category.slug}`}>
          /categorias/{category.slug}
        </Link>{" "}
        (aparece quando a categoria tem adesivo à venda).
      </p>
      <section className="card stack" aria-labelledby="pagina-categoria">
        <h2 id="pagina-categoria">Texto da página</h2>
        <ActionForm
          action={updateCategoryPageAction}
          submitLabel="Salvar página"
          variant="outline"
        >
          <input type="hidden" name="id" value={category.id} />
          <div className="field">
            <label htmlFor="category-heading">Título (opcional)</label>
            <input
              id="category-heading"
              name="heading"
              defaultValue={category.heading ?? ""}
              placeholder={categoryHeading({ ...category, heading: null })}
              maxLength={80}
              aria-describedby="category-heading-hint"
            />
            <p id="category-heading-hint" className="field-hint">
              Use as palavras que as pessoas buscam. Vazio: “
              {categoryHeading({ ...category, heading: null })}”.
            </p>
          </div>
          <div className="field">
            <label htmlFor="category-description">Introdução</label>
            <textarea
              id="category-description"
              name="description"
              rows={6}
              defaultValue={category.description}
              maxLength={CATEGORY_DESCRIPTION_MAX}
              aria-describedby="category-description-hint"
            />
            <p id="category-description-hint" className="field-hint">
              Até {CATEGORY_DESCRIPTION_MAX} caracteres; linha em branco separa
              parágrafos. O começo vira a descrição no Google.
            </p>
          </div>
        </ActionForm>
      </section>
    </>
  );
}
