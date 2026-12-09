import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PIX_KEY_TYPE_LABELS, getArtistForAdmin } from "@/modules/creator";
import {
  ENTRY_TYPE_LABELS,
  LEDGER_PAGE_SIZE,
  MIN_PAYOUT_CENTS,
  RELEASE_AFTER_DAYS,
  brasiliaToday,
  getArtistStatement,
} from "@/modules/payout";
import { formatBRL, formatPercent } from "@/shared/money";
import { ActionForm } from "../../../_components/action-form";
import { ConfirmForm } from "../../../_components/confirm-form";
import {
  registerPayoutAction,
  setCommissionAction,
} from "../../../_lib/artist-admin-actions";
import { guardRoles } from "../../../_lib/guard";
import { reaisField } from "../../../_lib/money-input";
import { redirectIfReauthRequired } from "../../../_lib/reauth";

export const metadata: Metadata = { title: "Artista | Paster Stick" };

const DONE = {
  repasse: "Repasse registrado. O valor saiu do saldo disponível.",
  comissao: "Comissão atualizada. Vale para as próximas vendas.",
} as const;

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const day = (isoDate: string) => isoDate.split("-").reverse().join("/");

const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export default async function ArtistAdminPage({
  params,
  searchParams,
}: PageProps<"/adm/artistas/[id]">) {
  const { id } = await params;
  // Repetido do layout: a página renderiza em paralelo com ele
  const user = await guardRoles("adm", ["ADMIN"], `/adm/artistas/${id}`);
  if (!isUuid(id)) notFound();
  const { feito, mostrar } = await searchParams;
  // A chave completa só aparece quando pedida (consulta auditada)
  const artist = await getArtistForAdmin(user, id, mostrar === "pix").catch(
    (error: unknown) => {
      // Ver a chave inteira pede login recente: entra de novo e volta aqui
      redirectIfReauthRequired(error, `/adm/artistas/${id}?mostrar=pix`);
      throw error;
    },
  );
  if (!artist) notFound();
  const { balance, entries, payouts } = await getArtistStatement(user, id);
  const done =
    typeof feito === "string" && Object.hasOwn(DONE, feito)
      ? DONE[feito as keyof typeof DONE]
      : null;
  const canPay = balance.availableCents >= MIN_PAYOUT_CENTS;

  return (
    <div className="stack">
      <p>
        <Link href="/adm/artistas">← Artistas</Link>
      </p>
      {done && (
        <p className="alert" role="status">
          {done}
        </p>
      )}
      <div className="page-head">
        <div>
          <h1>{artist.displayName}</h1>
          <p className="muted">
            Comissão de {formatPercent(artist.commissionBps)} ·{" "}
            {artist.status === "ATIVO" ? (
              <Link href={`/clientzone/artistas/${artist.slug}`}>
                Página na loja
              </Link>
            ) : (
              "Suspenso (fora da loja)"
            )}
          </p>
        </div>
      </div>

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
          <dt>Repassado</dt>
          <dd>{formatBRL(balance.paidCents)}</dd>
        </div>
      </dl>
      <p className="field-hint">
        A venda fica pendente até {RELEASE_AFTER_DAYS} dias depois da entrega
        (prazo de arrependimento); cancelamento ou reembolso estorna.
      </p>

      <div className="form-row">
        <section className="card stack" aria-labelledby="repasse">
          <h2 id="repasse" className="h3">
            Registrar repasse
          </h2>
          <p>
            {PIX_KEY_TYPE_LABELS[artist.pixKeyType]}:{" "}
            <strong className="pix-key">
              {artist.pixKey ?? artist.maskedPixKey}
            </strong>
            <br />
            <span className="product-meta">
              Documento {artist.maskedDocument}
            </span>
          </p>
          {!artist.pixKey && (
            <form>
              <input type="hidden" name="mostrar" value="pix" />
              <button className="btn btn-outline">Mostrar chave Pix</button>
            </form>
          )}
          {canPay ? (
            <ConfirmForm
              action={registerPayoutAction}
              fields={{ artistId: artist.userId }}
              submitLabel="Registrar repasse"
              confirmTitle="Registrar o repasse?"
              confirmText={
                <p>
                  Confirme que o Pix já foi feito para a chave do artista. O
                  registro não pode ser desfeito.
                </p>
              }
            >
              <div className="field">
                <label htmlFor="valor">Valor do Pix (R$)</label>
                <input
                  id="valor"
                  name="valor"
                  inputMode="decimal"
                  required
                  defaultValue={reaisField(balance.availableCents)}
                />
              </div>
              <div className="field">
                <label htmlFor="data">Data do Pix</label>
                <input
                  id="data"
                  name="data"
                  type="date"
                  required
                  max={brasiliaToday(new Date())}
                  defaultValue={brasiliaToday(new Date())}
                />
              </div>
              <div className="field">
                <label htmlFor="referencia">Identificador do Pix</label>
                <input
                  id="referencia"
                  name="referencia"
                  required
                  minLength={3}
                  maxLength={120}
                  aria-describedby="referencia-dica"
                />
                <p id="referencia-dica" className="field-hint">
                  O código E2E do comprovante (começa com E).
                </p>
              </div>
            </ConfirmForm>
          ) : (
            <p className="muted">
              Repasse a partir de {formatBRL(MIN_PAYOUT_CENTS)} disponíveis.
            </p>
          )}
        </section>

        <section className="card stack" aria-labelledby="comissao">
          <h2 id="comissao" className="h3">
            Comissão
          </h2>
          <ActionForm
            action={setCommissionAction}
            submitLabel="Salvar comissão"
            variant="outline"
          >
            <input type="hidden" name="artistId" value={artist.userId} />
            <div className="field">
              <label htmlFor="comissao-valor">Percentual (%)</label>
              <input
                id="comissao-valor"
                name="comissao"
                inputMode="decimal"
                required
                defaultValue={(artist.commissionBps / 100)
                  .toString()
                  .replace(".", ",")}
                aria-describedby="comissao-dica"
              />
              <p id="comissao-dica" className="field-hint">
                Sobre o valor líquido do item. Vale para as próximas vendas.
              </p>
            </div>
          </ActionForm>
        </section>
      </div>

      <section className="stack" aria-labelledby="extrato">
        <h2 id="extrato" className="h3">
          Extrato
        </h2>
        {entries.length === 0 ? (
          <p className="empty">Nenhuma venda ainda.</p>
        ) : (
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
                    Pendente
                  </th>
                  <th scope="col" className="num">
                    Disponível
                  </th>
                </tr>
              </thead>
              <tbody>
                {entries.map((entry) => (
                  <tr key={entry.id}>
                    <td>{dateTime.format(entry.createdAt)}</td>
                    <td>
                      {ENTRY_TYPE_LABELS[entry.type]}
                      <br />
                      <span className="product-meta">{entry.description}</span>
                    </td>
                    <td className="num">
                      {entry.pendingCents ? formatBRL(entry.pendingCents) : "—"}
                    </td>
                    <td className="num">
                      {entry.availableCents
                        ? formatBRL(entry.availableCents)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {payouts.length > 0 && (
        <section className="stack" aria-labelledby="repasses">
          <h2 id="repasses" className="h3">
            Repasses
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
