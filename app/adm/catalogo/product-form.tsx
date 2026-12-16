"use client";

import { useActionState, useState, useTransition } from "react";
import type { Category, Product } from "@/modules/catalog";
import type { StickerFormat } from "@/shared/sticker-format";
import { FormFeedback } from "../../_components/action-form";
import {
  saveProductAction,
  type ProductFormState,
} from "../../_lib/catalog-actions";
import { uploadDirect } from "../../_lib/direct-upload";
import { requestHouseArtUploadAction } from "../../_lib/house-art-actions";
import { variantField } from "../../_lib/product-form";
import { ArtFileField, type ChosenArt } from "./art-file-field";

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
    format: product.format,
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
  formats,
  sizes,
  materials,
  formatHints,
}: {
  product: Product | null;
  categories: Category[];
  /** Formatos, tamanhos e materiais do catálogo (do servidor: fonte única). */
  formats: Option[];
  sizes: Option[];
  materials: Option[];
  /** Dica de cada formato para a arte; só no produto novo (L7). */
  formatHints?: Record<StickerFormat, string>;
}) {
  const [state, action, saving] = useActionState<ProductFormState, FormData>(
    saveProductAction,
    {},
  );
  const [uploading, startUpload] = useTransition();
  const [art, setArt] = useState<ChosenArt | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [format, setFormat] = useState<StickerFormat>(
    product?.format ?? "QUADRADO",
  );
  const pending = saving || uploading;
  // Depois de enviar, o React limpa o formulário: os campos voltam ao último envio
  const values = state.values ?? initialValues(product);
  const checked = (name: string) =>
    product || state.values ? values[name] === "on" : true;

  /**
   * Produto novo com arte: o arquivo vai antes direto ao storage, e a action
   * recebe só a chave (o servidor confere contra o formato antes de criar).
   */
  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!art) return; // sem arte, o formulário segue para a action
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    form.delete("arquivo");
    setUploadError(null);
    startUpload(async () => {
      const target = await uploadDirect(art.file, requestHouseArtUploadAction);
      if ("error" in target) {
        setUploadError(target.error);
        return;
      }
      form.set("arteKey", target.key);
      if (art.framing)
        form.set("arteEnquadramento", JSON.stringify(art.framing));
      startUpload(() => action(form));
    });
  }

  return (
    <form action={action} onSubmit={onSubmit} className="stack product-form">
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
        <label htmlFor="format">Formato</label>
        <select
          id="format"
          name="format"
          defaultValue={values.format ?? "QUADRADO"}
          key={values.format}
          aria-describedby="format-hint"
          onChange={(e) => setFormat(e.target.value as StickerFormat)}
        >
          {formats.map((f) => (
            <option key={f.value} value={f.value}>
              {f.label}
            </option>
          ))}
        </select>
        <p className="field-hint" id="format-hint">
          O tamanho é o lado maior: no retangular, 12 cm vira 9 × 12 cm; no
          redondo, ⌀ 12 cm. A arte precisa estar na proporção do formato.
        </p>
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
                <th scope="col">Lado maior</th>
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

      {formatHints && (
        <fieldset className="stack">
          <legend>Arte e arquivo de impressão</legend>
          <p className="field-hint">
            Produto da casa: a arte gera o arquivo de impressão (para os lotes)
            e a imagem de vitrine com a marca d&apos;água. Opcional agora, mas o
            produto só pode ser publicado com ela.
          </p>
          <ArtFileField
            id="arte-novo"
            label="Arquivo da arte (opcional)"
            format={format}
            hint={formatHints[format]}
            onChange={setArt}
          />
        </fieldset>
      )}

      {uploadError ? (
        <p className="alert alert-accent" role="alert">
          {uploadError}
        </p>
      ) : (
        <FormFeedback state={state} />
      )}
      <div>
        <button className="btn btn-outline" disabled={pending}>
          {uploading && !saving
            ? "Enviando a arte…"
            : pending
              ? "Salvando…"
              : product
                ? "Salvar alterações"
                : "Criar produto"}
        </button>
      </div>
    </form>
  );
}
