import type { Metadata } from "next";
import { formatLeadTime, getCatalogSettings } from "@/modules/catalog";
import { ActionForm } from "../../../_components/action-form";
import { updateSettingsAction } from "../../../_lib/catalog-actions";

export const metadata: Metadata = {
  title: "Configurações do catálogo | Paster Stick",
};

export default async function CatalogSettingsPage() {
  const settings = await getCatalogSettings();
  return (
    <>
      <h1>Configurações do catálogo</h1>
      <section className="card stack narrow" aria-label="Configurações">
        <ActionForm
          action={updateSettingsAction}
          submitLabel="Salvar configurações"
          variant="outline"
        >
          <div className="field">
            <label htmlFor="productionDays">
              Prazo de produção (dias úteis)
            </label>
            <input
              id="productionDays"
              name="productionDays"
              type="number"
              min={1}
              max={60}
              required
              defaultValue={settings.productionDays}
              aria-describedby="productionDays-hint"
            />
            <p className="field-hint" id="productionDays-hint">
              Fonte única do prazo: aparece igual no produto, no carrinho e nos
              e-mails. Hoje: &quot;{formatLeadTime(settings.productionDays)}
              &quot;.
            </p>
          </div>
          <div className="field">
            <label htmlFor="newBadgeDays">
              Selo &quot;Novo&quot; por (dias)
            </label>
            <input
              id="newBadgeDays"
              name="newBadgeDays"
              type="number"
              min={1}
              max={365}
              required
              defaultValue={settings.newBadgeDays}
            />
          </div>
          <div className="field">
            <label htmlFor="bestSellerCount">
              Produtos com selo &quot;Mais Vendido&quot; (top dos últimos 30
              dias)
            </label>
            <input
              id="bestSellerCount"
              name="bestSellerCount"
              type="number"
              min={1}
              max={50}
              required
              defaultValue={settings.bestSellerCount}
            />
          </div>
        </ActionForm>
      </section>
    </>
  );
}
