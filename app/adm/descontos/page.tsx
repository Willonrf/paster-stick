import type { Metadata } from "next";
import { headers } from "next/headers";
import { getCurrentUser } from "@/modules/identity";
import {
  listCouponsForAdmin,
  listQuantityTiers,
  type Coupon,
} from "@/modules/pricing";
import { formatBRL, formatPercent } from "@/shared/money";
import { ActionForm } from "../../_components/action-form";
import { InlineAction } from "../../_components/inline-action";
import {
  addTierAction,
  createCouponAction,
  removeTierAction,
  toggleCouponAction,
} from "../../_lib/pricing-actions";

export const metadata: Metadata = {
  title: "Descontos e cupons | Paster Stick",
};

const dateFormat = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

function validity(coupon: Coupon) {
  // O fim é exclusivo (dia seguinte, 00:00): mostra o último dia válido
  const last = coupon.endsAt && new Date(coupon.endsAt.getTime() - 1);
  if (coupon.startsAt && last) {
    return `${dateFormat.format(coupon.startsAt)} a ${dateFormat.format(last)}`;
  }
  if (last) return `até ${dateFormat.format(last)}`;
  if (coupon.startsAt) return `desde ${dateFormat.format(coupon.startsAt)}`;
  return "Sem prazo";
}

export default async function DiscountsPage() {
  const user = (await getCurrentUser(await headers()))!;
  const [tiers, coupons] = await Promise.all([
    listQuantityTiers(),
    listCouponsForAdmin(user),
  ]);

  return (
    <div className="stack">
      <h1>Descontos e cupons</h1>

      <section className="card stack" aria-labelledby="tiers">
        <h2 id="tiers">Desconto progressivo</h2>
        <p className="field-hint">
          Vale pela quantidade total de adesivos no carrinho; aplica-se a maior
          faixa atingida.
        </p>
        {tiers.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">A partir de</th>
                  <th scope="col" className="num">
                    Desconto
                  </th>
                  <th scope="col">
                    <span className="visually-hidden">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {tiers.map((tier) => (
                  <tr key={tier.minQuantity}>
                    <td>{tier.minQuantity} adesivos</td>
                    <td className="num">{formatPercent(tier.percentBps)}</td>
                    <td>
                      <InlineAction
                        action={removeTierAction}
                        fields={{ minQuantity: String(tier.minQuantity) }}
                        label="Remover"
                        accessibleLabel={`Remover faixa de ${tier.minQuantity} adesivos`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Nenhuma faixa: o carrinho não tem desconto por quantidade.</p>
        )}
        <ActionForm
          action={addTierAction}
          submitLabel="Adicionar faixa"
          variant="outline"
        >
          <div className="form-row">
            <div className="field">
              <label htmlFor="minQuantity">A partir de (adesivos)</label>
              <input
                id="minQuantity"
                name="minQuantity"
                type="number"
                min={2}
                max={10000}
                required
              />
            </div>
            <div className="field">
              <label htmlFor="percent">Desconto (%)</label>
              <input
                id="percent"
                name="percent"
                inputMode="decimal"
                placeholder="10"
                required
              />
            </div>
          </div>
        </ActionForm>
      </section>

      <section className="card stack" aria-labelledby="coupons">
        <h2 id="coupons">Cupons</h2>
        {coupons.length > 0 ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Código</th>
                  <th scope="col">Desconto</th>
                  <th scope="col">Regras</th>
                  <th scope="col">Validade</th>
                  <th scope="col" className="num">
                    Usos
                  </th>
                  <th scope="col">Status</th>
                  <th scope="col">
                    <span className="visually-hidden">Ações</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {coupons.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <strong>{c.code}</strong>
                    </td>
                    <td>
                      {c.kind === "PERCENTUAL"
                        ? formatPercent(c.value)
                        : formatBRL(c.value)}
                    </td>
                    <td className="product-meta">
                      {[
                        c.minSubtotalCents !== null &&
                          `mínimo ${formatBRL(c.minSubtotalCents)}`,
                        c.maxUsesPerCustomer !== null &&
                          `${c.maxUsesPerCustomer} por cliente`,
                        c.combinable
                          ? "acumula com o progressivo"
                          : "não acumula",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </td>
                    <td>{validity(c)}</td>
                    <td className="num">
                      {c.uses}
                      {c.maxUses !== null && ` / ${c.maxUses}`}
                    </td>
                    <td>
                      <span
                        className={`status ${c.active ? "status-PUBLICADO" : "status-DESPUBLICADO"}`}
                      >
                        {c.active ? "Ativo" : "Inativo"}
                      </span>
                    </td>
                    <td>
                      <InlineAction
                        action={toggleCouponAction}
                        fields={{ id: c.id, active: String(!c.active) }}
                        label={c.active ? "Desativar" : "Ativar"}
                        accessibleLabel={`${c.active ? "Desativar" : "Ativar"} cupom ${c.code}`}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Nenhum cupom criado.</p>
        )}

        <h3>Novo cupom</h3>
        <ActionForm
          action={createCouponAction}
          submitLabel="Criar cupom"
          variant="outline"
        >
          <div className="form-row">
            <div className="field">
              <label htmlFor="code">Código</label>
              <input
                id="code"
                name="code"
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={30}
                required
                aria-describedby="code-hint"
              />
              <p className="field-hint" id="code-hint">
                Letras, números ou hífen.
              </p>
            </div>
            <div className="field">
              <label htmlFor="kind">Tipo</label>
              <select id="kind" name="kind" defaultValue="PERCENTUAL">
                <option value="PERCENTUAL">Percentual (%)</option>
                <option value="FIXO">Valor fixo (R$)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="value">Desconto</label>
              <input
                id="value"
                name="value"
                inputMode="decimal"
                placeholder="10"
                required
              />
            </div>
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="minSubtotal">
                Subtotal mínimo (R$, opcional)
              </label>
              <input id="minSubtotal" name="minSubtotal" inputMode="decimal" />
            </div>
            <div className="field">
              <label htmlFor="maxUses">Limite total de usos (opcional)</label>
              <input id="maxUses" name="maxUses" type="number" min={1} />
            </div>
            <div className="field">
              <label htmlFor="maxUsesPerCustomer">
                Limite por cliente (opcional)
              </label>
              <input
                id="maxUsesPerCustomer"
                name="maxUsesPerCustomer"
                type="number"
                min={1}
              />
            </div>
          </div>
          <div className="form-row">
            <div className="field">
              <label htmlFor="startsAt">Início (opcional)</label>
              <input id="startsAt" name="startsAt" type="date" />
            </div>
            <div className="field">
              <label htmlFor="endsAt">Último dia (opcional)</label>
              <input id="endsAt" name="endsAt" type="date" />
            </div>
          </div>
          <label className="check">
            <input type="checkbox" name="combinable" />
            Acumula com o desconto progressivo (senão, vale o maior dos dois)
          </label>
        </ActionForm>
      </section>
    </div>
  );
}
