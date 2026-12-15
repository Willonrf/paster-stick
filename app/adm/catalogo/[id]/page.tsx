import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  FORMAT_LABELS,
  PRODUCT_STATUS_LABELS,
  getProductForAdmin,
  listCategories,
} from "@/modules/catalog";
import { getHouseArtFiles } from "@/modules/curation";
import { getCurrentUser, getUserNames } from "@/modules/identity";
import { formatHint } from "../../../_lib/format-hints";
import { ActionForm } from "../../../_components/action-form";
import { changeProductStatusAction } from "../../../_lib/catalog-actions";
import { ProductForm } from "../product-form";
import { variantOptions } from "../options";
import { HouseArtForm } from "./house-art-form";

export const metadata: Metadata = { title: "Editar produto | Paster Stick" };

export default async function EditProductPage({
  params,
  searchParams,
}: PageProps<"/adm/catalogo/[id]">) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const user = (await getCurrentUser(await headers()))!;
  const [product, categories] = await Promise.all([
    getProductForAdmin(user, id),
    listCategories(),
  ]);
  if (!product) notFound();
  const artist = product.artistId
    ? (await getUserNames([product.artistId])).get(product.artistId)
    : null;
  const houseArt =
    !product.artistId && product.artworkId
      ? await getHouseArtFiles(user, product.artworkId)
      : null;
  const created = (await searchParams).criado === "1";
  const published = product.status === "PUBLICADO";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>{product.name}</h1>
          <p className="muted">
            <span className={`status status-${product.status.toLowerCase()}`}>
              {PRODUCT_STATUS_LABELS[product.status]}
            </span>{" "}
            · /{product.slug}
          </p>
        </div>
        {published && (
          <Link href={`/adesivos/${product.slug}`}>Ver na loja</Link>
        )}
      </div>
      {created && (
        <p className="alert" role="status">
          Produto criado como rascunho.
        </p>
      )}

      {!product.artistId && (
        <section className="card stack" aria-labelledby="arte-da-casa">
          <h2 id="arte-da-casa">Arte e arquivo de impressão</h2>
          {!houseArt ? (
            <p>
              Produto da casa ainda sem arte: envie o arquivo para ele ganhar o
              arquivo de impressão (e entrar nos lotes) e a imagem de vitrine.
            </p>
          ) : houseArt.derived ? (
            <div className="house-art">
              {houseArt.showcaseUrl && (
                // eslint-disable-next-line @next/next/no-img-element -- URL assinada de curta duração
                <img
                  src={houseArt.showcaseUrl}
                  alt={`Vitrine gerada da arte de ${product.name}`}
                  width={240}
                  height={240}
                  className="house-art-preview"
                />
              )}
              <ul className="stack">
                {houseArt.printUrl && (
                  <li>
                    <a href={houseArt.printUrl}>
                      Baixar o arquivo de impressão
                    </a>
                  </li>
                )}
                {houseArt.cutUrl && (
                  <li>
                    <a href={houseArt.cutUrl}>Baixar o arquivo de corte</a>
                  </li>
                )}
                {houseArt.kind === "PDF" && (
                  <li className="field-hint">
                    Arte em PDF: sem imagem de vitrine e impressa à parte, fora
                    dos lotes.
                  </li>
                )}
              </ul>
            </div>
          ) : (
            <p role="status">
              Gerando o arquivo de impressão e a vitrine. Recarregue em
              instantes.
            </p>
          )}
          <HouseArtForm
            productId={product.id}
            format={product.format}
            hint={formatHint(product.format)}
            replacing={!!houseArt}
            hasImage={!!product.imageUrl}
          />
          <p className="field-hint">
            A arte segue o formato do produto: {FORMAT_LABELS[product.format]}.
            Mudar o formato no formulário abaixo tira a arte atual: envie a nova
            depois.
          </p>
        </section>
      )}

      {product.artworkId && product.artistId && (
        <section className="card stack" aria-labelledby="arte">
          <h2 id="arte">Arte do artista</h2>
          <p>
            Criado da arte aprovada na curadoria
            {artist && (
              <>
                {" "}
                de <strong>{artist.name}</strong>
              </>
            )}
            .{" "}
            <Link href={`/adm/curadoria/${product.artworkId}`}>
              Ver a arte na curadoria
            </Link>
          </p>
          {!product.imageUrl && (
            <p className="field-hint">
              Adicione a imagem de vitrine (mockup do adesivo) e a categoria
              antes de publicar: o arquivo de impressão não vai para a loja.
            </p>
          )}
        </section>
      )}

      <section className="card stack" aria-labelledby="publicacao">
        <h2 id="publicacao">Publicação</h2>
        <p>
          {published
            ? "Visível na loja. Despublique para tirar da vitrine e da busca."
            : "Fora da loja. Publique para aparecer na vitrine e na busca."}
        </p>
        <ActionForm
          action={changeProductStatusAction}
          submitLabel={published ? "Despublicar" : "Publicar na loja"}
          variant="outline"
        >
          <input type="hidden" name="id" value={product.id} />
          <input
            type="hidden"
            name="status"
            value={published ? "despublicar" : "publicar"}
          />
        </ActionForm>
      </section>

      <ProductForm
        product={product}
        categories={categories}
        {...variantOptions}
      />
    </>
  );
}
