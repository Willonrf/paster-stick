import type { Metadata } from "next";
import Link from "next/link";
import {
  ORDER_STATUS_LABELS,
  formatOrderNumber,
  listCustomerOrders,
} from "@/modules/ordering";
import { formatBRL } from "@/shared/money";
import { guardArea } from "../../../_lib/guard";

export const metadata: Metadata = { title: "Meus pedidos | Paster Stick" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export default async function OrdersPage() {
  const user = await guardArea("conta", "/clientzone/conta/pedidos");
  const orders = await listCustomerOrders(user);
  return (
    <div className="stack">
      <h1>Meus pedidos</h1>
      {orders.length === 0 ? (
        <p>
          Você ainda não fez pedidos.{" "}
          <Link href="/clientzone/produtos">Ver adesivos</Link>
        </p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">Pedidos</caption>
            <thead>
              <tr>
                <th scope="col">Pedido</th>
                <th scope="col">Data</th>
                <th scope="col">Situação</th>
                <th scope="col" className="num">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {orders.map((order) => (
                <tr key={order.id}>
                  <td>
                    <Link href={`/clientzone/conta/pedidos/${order.id}`}>
                      {formatOrderNumber(order.number)}
                    </Link>
                  </td>
                  <td>{dateFormat.format(order.createdAt)}</td>
                  <td>{ORDER_STATUS_LABELS[order.status]}</td>
                  <td className="num">{formatBRL(order.totalCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
