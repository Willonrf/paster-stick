"use client";

import { useActionState } from "react";
import type { Category, Product } from "@/modules/catalog";
import { FormFeedback } from "../../_components/action-form";
import {
  saveProductAction,
  type ProductFormState,
} from "../../_lib/catalog-actions";
import { variantField } from "../../_lib/product-form";

export interface Option {
  value: string;
  label: string;
}

/** Valores iniciais do formulário a partir do produto salvo (ou vazio). */
function initialValues(product: Product | null): Record<string, string> {
  if (!product) return {};
  const values: Record<string, string> = {
    name: product.name,
    description: product.description,
    categoryId: product.categoryId ?? "",
    imageUrl: product.imageUrl ?? "",
  };
  if (product.featured) values.featured = "on";
  for (const v of product.variants) {
    values[variantField("preco", v.size, v.material)] = (v.priceCents / 100)
      .toFixed(2)
      .replace(".", ",");
    if (v.active) values[variantField("ativa", v.size, v.material)] = "on";
  }
  return values;
}

export function ProductForm({
  product,
  categories,
  sizes,
  materials,
}: {
  product: Product | null;
  categories: Category[];
  /** Tamanhos e materiais do catálogo (vêm do servidor: fonte única). */
  sizes: Option[];
  materials: Option[];
}) {
  const [state, action, pending] = useActionState<ProductFormState, FormData>(
    saveProductAction,
    {},
  );
  // Depois de enviar, o React limpa o formulário: os campos voltam ao último envio
  const values = state.values ?? initialValues(product);
  const checked = (name: string) =>
    product || state.values ? values[name] === "on" : true;

  return (
    <form action={action} className="stack product-form">
      {product && <input type="hidden" name="id" value={product.id} />}
      <div className="field">
        <label htmlFor="name">Nome</label>
        <input
          id="name"
          name="name"
          autoComplete="off"
          required
          maxLength={120}
          defaultValue={values.name}
        />
      </div>
      <div className="field">
        <label htmlFor="description">Descrição</label>
        <textarea
          id="description"
          name="description"
          rows={4}
          maxLength={2000}
          defaultValue={values.description}
        />
      </div>
      <div className="form-row">
        <div className="field">
          <label htmlFor="categoryId">Categoria</label>
          <select
            id="categoryId"
            name="categoryId"
            defaultValue={values.categoryId ?? ""}
            key={values.categoryId}
          >
            <option value="">Sem categoria</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="imageUrl">Imagem (opcional)</label>
          <input
            id="imageUrl"
            name="imageUrl"
            autoComplete="off"
            inputMode="url"
            placeholder="https://…"
            aria-describedby="imageUrl-hint"
            defaultValue={values.imageUrl}
          />
          <p className="field-hint" id="imageUrl-hint">
            Endereço https:// da arte. O envio de arquivos chega com a
            curadoria.
          </p>
        </div>
      </div>
      <label className="check">
        <input
          type="checkbox"
          name="featured"
          defaultChecked={values.featured === "on"}
          key={`featured-${values.featured}`}
        />
        Mostrar nos destaques da loja
      </label>

      <fieldset className="variants">
        <legend>Variantes e preços</legend>
        <p className="field-hint">
          Preencha o preço (R$) de cada combinação vendida. Desmarque
          &quot;ativa&quot; para tirar da loja sem perder o preço.
        </p>
        <div className="table-wrap">
          <table className="table variant-grid">
            <thead>
              <tr>
                <th scope="col">Tamanho</th>
                {materials.map((m) => (
                  <th key={m.value} scope="col">
                    {m.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sizes.map(({ value: size, label: sizeLabel }) => (
                <tr key={size}>
                  <th scope="row">{sizeLabel}</th>
                  {materials.map(
                    ({ value: material, label: materialLabel }) => {
                      const price = variantField("preco", size, material);
                      const active = variantField("ativa", size, material);
                      return (
                        <td key={material}>
                          <div className="variant-cell">
                            <input
                              name={price}
                              inputMode="decimal"
                              placeholder="—"
                              aria-label={`Preço ${sizeLabel}, ${materialLabel}`}
                              defaultValue={values[price]}
                            />
                            <label className="check check-sm">
                              <input
                                type="checkbox"
                                name={active}
                                defaultChecked={checked(active)}
                                key={`${active}-${values[active]}`}
                                aria-label={`Ativa: ${sizeLabel}, ${materialLabel}`}
                              />
                              ativa
                            </label>
                          </div>
                        </td>
                      );
                    },
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </fieldset>

      <FormFeedback state={state} />
      <div>
        <button className="btn btn-outline" disabled={pending}>
          {pending
            ? "Salvando…"
            : product
              ? "Salvar alterações"
              : "Criar produto"}
        </button>
      </div>
    </form>
  );
}
