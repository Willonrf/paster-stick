import type { Metadata } from "next";
import Link from "next/link";
import { listArtistsForAdmin } from "@/modules/creator";
import {
  EMPTY_BALANCE,
  MIN_PAYOUT_CENTS,
  getArtistBalances,
} from "@/modules/payout";
import { formatBRL, formatPercent } from "@/shared/money";
import { guardRoles } from "../../_lib/guard";

export const metadata: Metadata = { title: "Artistas | Paster Stick" };

export default async function ArtistsAdminPage({
  searchParams,
}: PageProps<"/adm/artistas">) {
  const { filtro } = await searchParams;
  const onlyDue = filtro === "repassar";
  // Repetido do layout: a página renderiza em paralelo com ele
  const user = await guardRoles("adm", ["ADMIN"], "/adm/artistas");
  const [artists, balances] = await Promise.all([
    listArtistsForAdmin(user),
    getArtistBalances(user),
  ]);
  const rows = artists.map((artist) => ({
    artist,
    balance: balances.get(artist.userId) ?? EMPTY_BALANCE,
  }));
  const due = rows.filter((r) => r.balance.availableCents >= MIN_PAYOUT_CENTS);
  const shown = onlyDue ? due : rows;

  return (
    <div className="stack">
      <h1>Artistas</h1>
      <p className="muted">
        Comissão de cada artista, vendas ainda no prazo de arrependimento
        (pendente) e o que já pode ser repassado por Pix (a partir de{" "}
        {formatBRL(MIN_PAYOUT_CENTS)}).
      </p>
      <nav aria-label="Filtro dos artistas" className="chips chips-start">
        <Link href="/adm/artistas" aria-current={onlyDue ? undefined : "page"}>
          Todos <span className="count">{rows.length}</span>
        </Link>
        <Link
          href="/adm/artistas?filtro=repassar"
          aria-current={onlyDue ? "page" : undefined}
        >
          A repassar <span className="count">{due.length}</span>
        </Link>
      </nav>
      {shown.length === 0 ? (
        <p className="empty">
          {onlyDue
            ? "Nenhum artista com saldo para repassar."
            : "Nenhum artista cadastrado."}
        </p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">
              Artistas ({shown.length})
            </caption>
            <thead>
              <tr>
                <th scope="col">Artista</th>
                <th scope="col">Comissão</th>
                <th scope="col" className="num">
                  Pendente
                </th>
                <th scope="col" className="num">
                  Disponível
                </th>
                <th scope="col" className="num">
                  Repassado
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ artist, balance }) => (
                <tr key={artist.userId}>
                  <td>
                    <Link href={`/adm/artistas/${artist.userId}`}>
                      {artist.displayName}
                    </Link>
                    {artist.status === "SUSPENSO" && (
                      <span className="status tag-sm">Suspenso</span>
                    )}
                  </td>
                  <td>{formatPercent(artist.commissionBps)}</td>
                  <td className="num">{formatBRL(balance.pendingCents)}</td>
                  <td className="num">
                    <strong>{formatBRL(balance.availableCents)}</strong>
                  </td>
                  <td className="num">{formatBRL(balance.paidCents)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
