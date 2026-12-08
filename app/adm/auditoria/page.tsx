import type { Metadata } from "next";
import Link from "next/link";
import {
  AUDIT_CONTEXTS,
  actionLabel,
  auditSearchParams,
  listAuditLogs,
  parseAuditFilters,
  type AuditLog,
} from "@/modules/audit";
import { guardRoles } from "../../_lib/guard";

export const metadata: Metadata = { title: "Auditoria | Paster Stick" };

const dateTime = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "America/Sao_Paulo",
});

const ENTITY_LABELS: Record<string, string> = {
  order: "Pedido",
  product: "Produto",
  category: "Categoria",
  coupon: "Cupom",
  quantity_discount_tier: "Faixa de desconto",
  print_job: "Item de impressão",
  user: "Usuário",
  outbox_event: "Evento da fila",
  catalog_settings: "Configurações do catálogo",
  shipping_settings: "Configurações de frete",
};

/** Link para o registro quando ele tem tela no /adm. */
function entityHref(log: AuditLog) {
  if (log.entityType === "order") return `/adm/pedidos/${log.entityId}`;
  if (log.entityType === "product") return `/adm/catalogo/${log.entityId}`;
  return null;
}

const json = (value: Record<string, unknown> | null | undefined) =>
  value ? JSON.stringify(value, null, 2) : "—";

export default async function AuditPage({
  searchParams,
}: PageProps<"/adm/auditoria">) {
  const user = await guardRoles("adm", ["ADMIN"], "/adm/auditoria");
  const filters = parseAuditFilters(await searchParams);
  const { logs, hasNext } = await listAuditLogs(user, filters);
  const page = (n: number) =>
    `/adm/auditoria${auditSearchParams({ ...filters, page: n })}`;

  return (
    <div className="stack">
      <h1>Auditoria</h1>
      <p className="product-meta">
        Toda ação da equipe no /adm fica registrada aqui e não pode ser
        alterada.
      </p>
      <form className="filter-bar" role="search" action="/adm/auditoria">
        <div className="field">
          <label htmlFor="contexto">Área</label>
          <select
            id="contexto"
            name="contexto"
            defaultValue={filters.context ?? ""}
          >
            <option value="">Todas</option>
            {Object.entries(AUDIT_CONTEXTS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="busca">Buscar</label>
          <input
            id="busca"
            name="busca"
            type="search"
            defaultValue={filters.search ?? ""}
            placeholder="Ação ou id do registro"
          />
        </div>
        <button className="btn btn-outline btn-sm">Filtrar</button>
      </form>
      {logs.length === 0 ? (
        <p className="empty">Nenhuma ação encontrada com esses filtros.</p>
      ) : (
        <div className="table-wrap">
          <table className="table">
            <caption className="visually-hidden">Ações registradas</caption>
            <thead>
              <tr>
                <th scope="col">Quando</th>
                <th scope="col">Quem</th>
                <th scope="col">Ação</th>
                <th scope="col">Registro</th>
                <th scope="col">Detalhes</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const href = entityHref(log);
                const context = log.action.split(".")[0];
                return (
                  <tr key={log.id}>
                    <td>{dateTime.format(log.at)}</td>
                    <td>
                      {log.actorId === null ? (
                        "Sistema"
                      ) : log.actor ? (
                        <>
                          {log.actor.name}
                          <br />
                          <span className="product-meta">
                            {log.actor.email}
                          </span>
                        </>
                      ) : (
                        <span className="product-meta">{log.actorId}</span>
                      )}
                    </td>
                    <td>
                      <span className="tag">
                        {AUDIT_CONTEXTS[context] ?? context}
                      </span>{" "}
                      {actionLabel(log.action)}
                    </td>
                    <td>
                      {ENTITY_LABELS[log.entityType] ?? log.entityType}
                      <br />
                      {href ? (
                        <Link href={href} className="product-meta">
                          {log.entityId.slice(0, 8)}
                        </Link>
                      ) : (
                        <span className="product-meta">
                          {log.entityId.slice(0, 8)}
                        </span>
                      )}
                    </td>
                    <td>
                      <details>
                        <summary>Antes e depois</summary>
                        <pre className="audit-json">
                          {`Antes: ${json(log.before)}\nDepois: ${json(log.after)}`}
                        </pre>
                      </details>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {(filters.page > 1 || hasNext) && (
        <nav aria-label="Paginação" className="pagination">
          {filters.page > 1 && (
            <Link href={page(filters.page - 1)} rel="prev">
              Mais recentes
            </Link>
          )}
          <span>Página {filters.page}</span>
          {hasNext && (
            <Link href={page(filters.page + 1)} rel="next">
              Anteriores
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
