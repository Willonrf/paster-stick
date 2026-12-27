import type { Metadata } from "next";
import Link from "next/link";
import { countReviewQueues } from "@/modules/curation";
import { formatRate, getFunnelSummary } from "@/modules/funnel";
import {
  ORDER_STATUSES,
  ORDER_STATUS_LABELS,
  countOrdersByStatus,
  getSalesSummary,
} from "@/modules/ordering";
import { MIN_PAYOUT_CENTS, getArtistBalances } from "@/modules/payout";
import { STAGES, STAGE_LABELS, countPrintQueue } from "@/modules/production";
import { countSupportQueue } from "@/modules/support";
import { formatBRL } from "@/shared/money";
import { DASHBOARD_PERIODS, parsePeriod, periodStart } from "../_lib/dashboard";
import { guardArea } from "../_lib/guard";

export const metadata: Metadata = { title: "Painel | Paster Stick" };

/** Painel da equipe: o ADMIN vê vendas, curadoria e repasses; todos veem pedidos, fila e atendimento. */
export default async function AdminHome({ searchParams }: PageProps<"/adm">) {
  const user = await guardArea("adm", "/adm");
  const isAdmin = user.roles.includes("ADMIN");
  const days = parsePeriod((await searchParams).periodo);
  const since = periodStart(days, new Date());

  const [byStatus, queue, support, sales, funnel, reviews, balances] =
    await Promise.all([
      countOrdersByStatus(user),
      countPrintQueue(user),
      countSupportQueue(user),
      isAdmin ? getSalesSummary(user, since) : null,
      isAdmin ? getFunnelSummary(user, days) : null,
      isAdmin ? countReviewQueues(user) : null,
      isAdmin ? getArtistBalances(user) : null,
    ]);
  const queueTotal = STAGES.reduce((sum, s) => sum + (queue[s] ?? 0), 0);
  const dueArtists = balances
    ? [...balances.values()].filter((b) => b.availableCents >= MIN_PAYOUT_CENTS)
        .length
    : 0;
  const statuses = ORDER_STATUSES.filter((s) => byStatus[s]);

  return (
    <div className="stack">
      <h1>Painel administrativo</h1>

      {sales && (
        <section className="stack" aria-labelledby="vendas">
          <div className="page-head">
            <h2 id="vendas" className="h3">
              Vendas nos últimos {days} dias
            </h2>
            <nav aria-label="Período das vendas" className="chips">
              {DASHBOARD_PERIODS.map((d) => (
                <Link
                  key={d}
                  href={d === 30 ? "/adm" : `/adm?periodo=${d}`}
                  aria-current={d === days ? "page" : undefined}
                >
                  {d} dias
                </Link>
              ))}
            </nav>
          </div>
          <dl className="metrics">
            <div className="card">
              <dt>Vendas</dt>
              <dd>{formatBRL(sales.revenueCents)}</dd>
            </div>
            <div className="card">
              <dt>Pedidos pagos</dt>
              <dd>{sales.orders}</dd>
            </div>
            <div className="card">
              <dt>Ticket médio</dt>
              <dd>{formatBRL(sales.averageTicketCents)}</dd>
            </div>
            <div className="card">
              <dt>Adesivos vendidos</dt>
              <dd>{sales.items}</dd>
            </div>
          </dl>
          <p className="field-hint">
            Pedidos pagos no período, sem os cancelados e reembolsados; valores
            com frete e descontos.
          </p>
        </section>
      )}

      {funnel && (
        <section className="stack" aria-labelledby="funil">
          <h2 id="funil" className="h3">
            Funil de compra nos últimos {days} dias
          </h2>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Etapa</th>
                  <th scope="col" className="num">
                    Total
                  </th>
                  <th scope="col" className="num">
                    Passagem da etapa anterior
                  </th>
                </tr>
              </thead>
              <tbody>
                {funnel.rows.map((row) => (
                  <tr key={row.step}>
                    <th scope="row">{row.label}</th>
                    <td className="num">{row.count}</td>
                    <td className="num">{formatRate(row.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="field-hint">
            Conversão (pedidos pagos sobre produtos vistos):{" "}
            <strong>{formatRate(funnel.conversion)}</strong>. Contagem sem
            cookie: cada visita conta, inclusive quando a pessoa volta à página;
            robôs conhecidos ficam de fora.
          </p>
        </section>
      )}

      <div className="dashboard-grid">
        <section className="card stack" aria-labelledby="pedidos">
          <h2 id="pedidos" className="h3">
            Pedidos por status
          </h2>
          {statuses.length === 0 ? (
            <p className="empty">Nenhum pedido ainda.</p>
          ) : (
            <ul className="count-list">
              {statuses.map((status) => (
                <li key={status}>
                  <Link href={`/adm/pedidos?status=${status}`}>
                    {ORDER_STATUS_LABELS[status]}
                  </Link>
                  <strong>{byStatus[status]}</strong>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card stack" aria-labelledby="fila">
          <h2 id="fila" className="h3">
            Fila de impressão
          </h2>
          {queueTotal === 0 ? (
            <p className="empty">Nada para imprimir agora.</p>
          ) : (
            <ul className="count-list">
              {STAGES.filter((s) => queue[s]).map((stage) => (
                <li key={stage}>
                  <span>{STAGE_LABELS[stage]}</span>
                  <strong>{queue[stage]}</strong>
                </li>
              ))}
            </ul>
          )}
          <p>
            <Link href="/adm/producao">Abrir o quadro de produção</Link>
          </p>
        </section>

        <section className="card stack" aria-labelledby="atendimento">
          <h2 id="atendimento" className="h3">
            Atendimento
          </h2>
          {support.aguardando === 0 ? (
            <p className="empty">Nenhum chamado esperando resposta.</p>
          ) : (
            <ul className="count-list">
              <li>
                <span>Aguardando resposta</span>
                <strong>{support.aguardando}</strong>
              </li>
              {support.alerta > 0 && (
                <li>
                  <span>Vencem em 1 dia</span>
                  <strong>{support.alerta}</strong>
                </li>
              )}
              {support.vencidos > 0 && (
                <li>
                  <span>Prazo vencido</span>
                  <strong>{support.vencidos}</strong>
                </li>
              )}
            </ul>
          )}
          <p>
            <Link href="/adm/atendimento">Ver os chamados</Link>
          </p>
        </section>

        {reviews && (
          <section className="card stack" aria-labelledby="curadoria">
            <h2 id="curadoria" className="h3">
              Curadoria pendente
            </h2>
            <ul className="count-list">
              <li>
                <Link href="/adm/curadoria">Para revisar</Link>
                <strong>{reviews.revisar}</strong>
              </li>
              <li>
                <Link href="/adm/curadoria?fila=ajustes">
                  Aguardando ajustes do artista
                </Link>
                <strong>{reviews.ajustes}</strong>
              </li>
            </ul>
          </section>
        )}

        {balances && (
          <section className="card stack" aria-labelledby="repasses">
            <h2 id="repasses" className="h3">
              Repasses
            </h2>
            <ul className="count-list">
              <li>
                <Link href="/adm/artistas?filtro=repassar">
                  Artistas a repassar
                </Link>
                <strong>{dueArtists}</strong>
              </li>
            </ul>
          </section>
        )}
      </div>
    </div>
  );
}
