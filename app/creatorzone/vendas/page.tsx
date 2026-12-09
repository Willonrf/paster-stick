import type { Metadata } from "next";
import Link from "next/link";
import { PIX_KEY_TYPE_LABELS, getMyArtistProfile } from "@/modules/creator";
import {
  ENTRY_TYPE_LABELS,
  LEDGER_PAGE_SIZE,
  MIN_PAYOUT_CENTS,
  RELEASE_AFTER_DAYS,
  getMyArtistStatement,
} from "@/modules/payout";
import { formatBRL, formatPercent } from "@/shared/money";
import { guardArea } from "../../_lib/guard";

export const metadata: Metadata = {
  title: "Vendas e repasses | Paster Stick",
};

const date = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const day = (isoDate: string) => isoDate.split("-").reverse().join("/");

export default async function CreatorSalesPage() {
  const user = await guardArea("creatorzone", "/creatorzone/vendas");
  const [artist, { balance, sales, entries, payouts }] = await Promise.all([
    getMyArtistProfile(user),
    getMyArtistStatement(user),
  ]);
  const units = sales.reduce((sum, s) => sum + s.units, 0);

  return (
    <div className="stack">
      <h1>Vendas e repasses</h1>
      <p className="muted">
        {artist ? (
          <>
            Você recebe {formatPercent(artist.commissionBps)} do valor de cada
            adesivo vendido, depois dos descontos.{" "}
          </>
        ) : null}
        A venda fica pendente até {RELEASE_AFTER_DAYS} dias depois da entrega
        (prazo de arrependimento do cliente) e então fica disponível. O repasse
        é mensal, por Pix, a partir de {formatBRL(MIN_PAYOUT_CENTS)}{" "}
        disponíveis.
      </p>

      <dl className="metrics">
        <div className="card">
          <dt>Pendente</dt>
          <dd>{formatBRL(balance.pendingCents)}</dd>
        </div>
        <div className="card">
          <dt>Disponível</dt>
          <dd>{formatBRL(balance.availableCents)}</dd>
        </div>
        <div className="card">
          <dt>Já recebido</dt>
          <dd>{formatBRL(balance.paidCents)}</dd>
        </div>
      </dl>
      {artist && (
        <p className="field-hint">
          Os repasses vão para a chave Pix (
          {PIX_KEY_TYPE_LABELS[artist.pixKeyType]}) {artist.maskedPixKey}.{" "}
          <Link href="/creatorzone/cadastro">Trocar dados de repasse</Link>
        </p>
      )}

      <section className="stack" aria-labelledby="vendas">
        <h2 id="vendas" className="h3">
          Adesivos vendidos{units > 0 && ` (${units})`}
        </h2>
        {sales.length === 0 ? (
          <p className="empty">
            Nenhuma venda ainda. Quando um pedido com a sua arte for faturado,
            ele aparece aqui.
          </p>
        ) : (
          <div
            className="table-wrap"
            role="region"
            aria-labelledby="vendas"
            tabIndex={0}
          >
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Adesivo</th>
                  <th scope="col" className="num">
                    Unidades
                  </th>
                  <th scope="col" className="num">
                    Comissão
                  </th>
                </tr>
              </thead>
              <tbody>
                {sales.map((s) => (
                  <tr key={s.productId}>
                    <td>{s.productName}</td>
                    <td className="num">{s.units}</td>
                    <td className="num">{formatBRL(s.commissionCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {entries.length > 0 && (
        <section className="stack" aria-labelledby="extrato">
          <h2 id="extrato" className="h3">
            Extrato
          </h2>
          <div
            className="table-wrap"
            role="region"
            aria-labelledby="extrato"
            tabIndex={0}
          >
            <table className="table">
              <caption className="visually-hidden">
                Últimos {LEDGER_PAGE_SIZE} lançamentos
              </caption>
              <thead>
                <tr>
                  <th scope="col">Data</th>
                  <th scope="col">Lançamento</th>
                  <th scope="col" className="num">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{date.format(entry.createdAt)}</td>
                    <td>
                      {ENTRY_TYPE_LABELS[entry.type]}
                      <br />
                      <span className="product-meta">{entry.description}</span>
                    </td>
                    <td className="num">
                      {formatBRL(
                        entry.type === "DISPONIVEL"
                          ? entry.availableCents
                          : entry.pendingCents + entry.availableCents,
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {payouts.length > 0 && (
        <section className="stack" aria-labelledby="repasses">
          <h2 id="repasses" className="h3">
            Repasses recebidos
          </h2>
          <div
            className="table-wrap"
            role="region"
            aria-labelledby="repasses"
            tabIndex={0}
          >
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Data do Pix</th>
                  <th scope="col">Identificador</th>
                  <th scope="col" className="num">
                    Valor
                  </th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((p) => (
                  <tr key={p.id}>
                    <td>{day(p.paidOn)}</td>
                    <td className="pix-key">{p.reference}</td>
                    <td className="num">{formatBRL(p.amountCents)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
