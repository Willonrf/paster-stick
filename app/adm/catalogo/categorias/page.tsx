import type { Metadata } from "next";
import Link from "next/link";
import { listCategories } from "@/modules/catalog";
import { ActionForm } from "../../../_components/action-form";
import { createCategoryAction } from "../../../_lib/catalog-actions";

export const metadata: Metadata = { title: "Categorias | Paster Stick" };

export default async function CategoriesPage() {
  const categories = await listCategories();
  return (
    <>
      <h1>Categorias</h1>
      <div className="split">
        <section className="card stack" aria-labelledby="nova-categoria">
          <h2 id="nova-categoria">Nova categoria</h2>
          <ActionForm
            action={createCategoryAction}
            submitLabel="Criar categoria"
            variant="outline"
          >
            <div className="field">
              <label htmlFor="category-name">Nome</label>
              <input
                id="category-name"
                name="name"
                autoComplete="off"
                required
                minLength={2}
                maxLength={60}
              />
            </div>
          </ActionForm>
        </section>
        {categories.length === 0 ? (
          <p className="empty">Nenhuma categoria ainda.</p>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <caption className="visually-hidden">Categorias</caption>
              <thead>
                <tr>
                  <th scope="col">Nome</th>
                  <th scope="col">Endereço na loja</th>
                  <th scope="col">
                    <span className="visually-hidden">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>
                      <code>/categorias/{c.slug}</code>
                    </td>
                    <td>
                      <Link href={`/adm/catalogo/categorias/${c.id}`}>
                        Editar página
                        <span className="visually-hidden"> de {c.name}</span>
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
