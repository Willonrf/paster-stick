import type { Metadata } from "next";
import Link from "next/link";
import {
  ADMIN_PAGE_SIZE,
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  adminOrderSearchParams,
  formatOrderNumber,
  listOrdersForAdmin,
  parseAdminOrderFilters,
} from "@/modules/ordering";
import { formatBRL } from "@/shared/money";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = { title: "Pedidos | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function AdminOrdersPage({
  searchParams,
}: PageProps<"/adm/pedidos">) {
  const user = await guardArea("adm", "/adm/pedidos");
  const filters = parseAdminOrderFilters(await searchParams);
  const result = await listOrdersForAdmin(user, filters);
  const pageCount = Math.max(1, Math.ceil(result.total / ADMIN_PAGE_SIZE));
  const totalAll = Object.values(result.byStatus).reduce(
    (sum, n) => sum + (n ?? 0),
    0,
  );
  const href = (patch: Partial<typeof filters>) =>
    `/adm/pedidos${adminOrderSearchParams({ ...filters, page: 1, ...patch })}`;

  return (
    <div className="stack">
      <h1>Pedidos</h1>
      <form className="filter-bar" role="search" action="/adm/pedidos">
        {filters.status && (
          <input type="hidden" name="status" value={filters.status} />
        )}
        <div className="field">
          <label htmlFor="q">Buscar</label>
          <input
            id="q"
            name="q"
            type="search"
            defaultValue={filters.query}
            placeholder="#1001, nome ou e-mail do cliente"
          />
        </div>
        <button className="btn btn-outline btn-sm">Buscar</button>
      </form>
      <nav aria-label="Filtrar por situação" className="chips chips-start">
        <Link
          href={href({ status: null })}
          aria-current={filters.status === null ? "page" : undefined}
        >
          Todos <span className="count">{totalAll}</span>
        </Link>
        {ORDER_STATUSES.filter((s) => result.byStatus[s]).map((status) => (
          <Link
            key={status}
            href={href({ status })}
            aria-current={filters.status === status ? "page" : undefined}
          >
            {ORDER_STATUS_LABELS[status]}{" "}
            <span className="count">{result.byStatus[status]}</span>
          </Link>
        ))}
      </nav>
      {result.rows.length === 0 ? (
        <p className="empty">Nenhum pedido encontrado com esses filtros.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">
              Pedidos ({result.total})
            </caption>
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Data</th>
                <th scope="col">Cliente</th>
                <th scope="col">Situação</th>
                <th scope="col" className="num">
                  Adesivos
                </th>
                <th scope="col" className="num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {result.rows.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link href={`/adm/pedidos/${order.id}`}>
                      {formatOrderNumber(order.number)}
                    </Link>
                  </td>
                  <td>{dateTime.format(order.createdAt)}</td>
                  <td>
                    {order.customerName}
                    <br />
                    <span className="product-meta">{order.customerEmail}</span>
                  </td>
                  <td>
                    <span
                      className={`status status-${order.status.toLowerCase()}`}
                    >
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </td>
                  <td className="num">{order.quantity}</td>
                  <td className="num">{formatBRL(order.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pageCount > 1 && (
        <nav aria-label="Paginação" className="pagination">
          {filters.page > 1 && (
            <Link href={href({ page: filters.page - 1 })} rel="prev">
              Anterior
            </Link>
          )}
          <span>
            Página {filters.page} de {pageCount}
          </span>
          {filters.page < pageCount && (
            <Link href={href({ page: filters.page + 1 })} rel="next">
              Próxima
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
