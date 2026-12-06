import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { PRODUCT_STATUS_LABELS, listProductsForAdmin } from "@/modules/catalog";
import { getCurrentUser } from "@/modules/identity";
import { formatBRL } from "@/shared/money";

export const metadata: Metadata = { title: "Catálogo | Paster Stick" };

export default async function CatalogAdminPage() {
  const user = (await getCurrentUser(await headers()))!;
  const products = await listProductsForAdmin(user);
  return (
    <>
      <div className="page-head">
        <h1>Produtos</h1>
        <Link href="/adm/catalogo/novo" className="btn btn-outline btn-sm">
          Novo produto
        </Link>
      </div>
      {products.length === 0 ? (
        <p className="empty">
          Nenhum produto ainda. Comece criando as categorias e depois o primeiro
          produto.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">Produtos do catálogo</caption>
            <thead>
              <tr>
                <th scope="col">Produto</th>
                <th scope="col">Categoria</th>
                <th scope="col">Status</th>
                <th scope="col" className="num">
                  Variantes ativas
                </th>
                <th scope="col" className="num">
                  A partir de
                </th>
              </tr>
            </thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id}>
                  <td>
                    <Link href={`/adm/catalogo/${p.id}`}>{p.name}</Link>
                    {p.featured && <span className="tag tag-sm">Destaque</span>}
                  </td>
                  <td>{p.categoryName ?? "—"}</td>
                  <td>
                    <span className={`status status-${p.status.toLowerCase()}`}>
                      {PRODUCT_STATUS_LABELS[p.status]}
                    </span>
                  </td>
                  <td className="num">{p.activeVariants}</td>
                  <td className="num">
                    {p.priceFromCents === null
                      ? "—"
                      : formatBRL(p.priceFromCents)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
