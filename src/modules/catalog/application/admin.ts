import type { EntityManager } from "typeorm";
import { authorize, type CurrentUser } from "@/modules/identity";
import {
  assertCategoryName,
  assertCategoryPage,
  type Category,
} from "../domain/category";
import { CatalogError } from "../domain/errors";
import {
  applyInput,
  assertProductInput,
  publish,
  unpublish,
  type Product,
  type ProductInput,
} from "../domain/product";
import { assertSettings, type CatalogSettings } from "../domain/settings";
import type { EventBus } from "@/shared/events";
import { slugify, uniqueSlug } from "@/shared/slug";
import {
  PRODUTO_DESPUBLICADO,
  PRODUTO_PUBLICADO,
  type ProdutoPublicacaoV1,
} from "../events";
import type { CatalogRepository, RecordAuditLog } from "./ports";

interface Deps {
  repository: CatalogRepository;
  /** Endereço da imagem de vitrine gerada da arte (curation). */
  showcasePath: (artworkId: string) => string;
  /** A arte já tem o arquivo de impressão gerado (curation)? */
  artworkReady: (artworkId: string) => Promise<boolean>;
  recordAuditLog: RecordAuditLog;
  events: EventBus;
  now?: () => Date;
}

/** Resumo do produto gravado na auditoria (antes/depois). */
const snapshot = (product: Product) => ({
  name: product.name,
  status: product.status,
  featured: product.featured,
  categoryId: product.categoryId,
  imageUrl: product.imageUrl,
  format: product.format,
  variants: product.variants.map((v) => ({
    sku: v.sku,
    priceCents: v.priceCents,
    active: v.active,
  })),
});

/** Casos de uso do /adm/catalogo: só ADMIN (com 2FA), sempre auditados. */
export function makeCatalogAdmin({
  showcasePath,
  artworkReady,
  repository,
  recordAuditLog,
  events,
  now,
}: Deps) {
  const clock = now ?? (() => new Date());

  async function load(manager: EntityManager, id: string) {
    const product = await repository.findProduct(manager, id);
    if (!product) throw new CatalogError("Produto não encontrado.");
    return product;
  }

  async function assertCategory(manager: EntityManager, id: string | null) {
    if (id && !(await repository.categoryExists(manager, id))) {
      throw new CatalogError("Categoria não encontrada.");
    }
  }

  async function changeStatus(
    manager: EntityManager,
    actor: CurrentUser,
    id: string,
    change: (product: Product) => Product,
    action: string,
  ) {
    authorize(actor, ["ADMIN"]);
    const before = await load(manager, id);
    const after = change(before);
    await repository.updateProduct(manager, after);
    const payload: ProdutoPublicacaoV1 = {
      productId: after.id,
      slug: after.slug,
      name: after.name,
      artistId: after.artistId,
      artworkId: after.artworkId,
    };
    await events.publish(manager, [
      {
        type:
          after.status === "PUBLICADO"
            ? PRODUTO_PUBLICADO
            : PRODUTO_DESPUBLICADO,
        version: 1,
        aggregateId: after.id,
        payload,
      },
    ]);
    await recordAuditLog(manager, {
      actorId: actor.id,
      action,
      entityType: "product",
      entityId: id,
      before: { status: before.status },
      after: { status: after.status },
    });
  }

  return {
    /** Confere o formulário antes de enviar a arte do produto novo. */
    checkNewProduct(actor: CurrentUser, input: ProductInput) {
      authorize(actor, ["ADMIN"]);
      assertProductInput(input);
    },

    async createProduct(
      manager: EntityManager,
      actor: CurrentUser,
      input: ProductInput,
    ): Promise<string> {
      authorize(actor, ["ADMIN"]);
      assertProductInput(input);
      await assertCategory(manager, input.categoryId);
      const slug = await uniqueSlug(slugify(input.name), (s) =>
        repository.slugTaken(manager, s),
      );
      const product = applyInput(
        {
          id: "",
          slug,
          name: "",
          description: "",
          categoryId: null,
          imageUrl: null,
          format: "QUADRADO",
          featured: false,
          status: "RASCUNHO",
          publishedAt: null,
          artistId: null,
          artworkId: null,
        },
        input,
      );
      const { id: _draftId, ...data } = product;
      void _draftId;
      const id = await repository.insertProduct(manager, data);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "catalog.produto_criado",
        entityType: "product",
        entityId: id,
        after: snapshot(product),
      });
      return id;
    },

    async updateProduct(
      manager: EntityManager,
      actor: CurrentUser,
      id: string,
      input: ProductInput,
    ) {
      authorize(actor, ["ADMIN"]);
      const before = await load(manager, id);
      await assertCategory(manager, input.categoryId);
      let after = applyInput(before, input);
      // Produto da casa mudou de formato: a arte (no formato antigo) sai,
      // e a imagem gerada dela também; a tela pede a arte nova
      if (
        !before.artistId &&
        before.artworkId &&
        after.format !== before.format
      ) {
        const generated = showcasePath(before.artworkId);
        after = {
          ...after,
          artworkId: null,
          imageUrl: after.imageUrl === generated ? null : after.imageUrl,
        };
      }
      await repository.updateProduct(manager, after);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "catalog.produto_alterado",
        entityType: "product",
        entityId: id,
        before: snapshot(before),
        after: snapshot(after),
      });
    },

    /** Produto da casa que pode receber arte (só ADMIN). */
    async houseProduct(manager: EntityManager, actor: CurrentUser, id: string) {
      authorize(actor, ["ADMIN"]);
      const product = await load(manager, id);
      if (product.artistId) {
        throw new CatalogError("Produto de artista: a arte vem da curadoria.");
      }
      return product;
    },

    /**
     * Liga a arte da casa enviada. A vitrine passa a ser a gerada da arte;
     * a arte em PDF não gera vitrine e o produto fica com a imagem que tinha.
     */
    async attachHouseArt(
      manager: EntityManager,
      actor: CurrentUser,
      id: string,
      artworkId: string,
      hasShowcase: boolean,
    ) {
      authorize(actor, ["ADMIN"]);
      const before = await load(manager, id);
      if (before.artistId) {
        throw new CatalogError("Produto de artista: a arte vem da curadoria.");
      }
      const imageUrl = hasShowcase ? showcasePath(artworkId) : before.imageUrl;
      await repository.setArtwork(manager, id, artworkId, imageUrl);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "catalog.arte_da_casa_enviada",
        entityType: "product",
        entityId: id,
        before: { artworkId: before.artworkId, imageUrl: before.imageUrl },
        after: { artworkId, imageUrl },
      });
    },

    /** Publica só com a arte e o arquivo de impressão prontos (L7). */
    async publishProduct(
      manager: EntityManager,
      actor: CurrentUser,
      id: string,
    ) {
      authorize(actor, ["ADMIN"]);
      const product = await load(manager, id);
      if (!product.artworkId) {
        throw new CatalogError("Envie a arte do produto antes de publicar.");
      }
      if (!(await artworkReady(product.artworkId))) {
        throw new CatalogError(
          "O arquivo de impressão da arte ainda está sendo gerado. Tente de novo em instantes.",
        );
      }
      await changeStatus(
        manager,
        actor,
        id,
        (p) => publish(p, clock()),
        "catalog.produto_publicado",
      );
    },

    unpublishProduct: (
      manager: EntityManager,
      actor: CurrentUser,
      id: string,
    ) =>
      changeStatus(
        manager,
        actor,
        id,
        unpublish,
        "catalog.produto_despublicado",
      ),

    async createCategory(
      manager: EntityManager,
      actor: CurrentUser,
      rawName: string,
    ): Promise<Category> {
      authorize(actor, ["ADMIN"]);
      const name = assertCategoryName(rawName);
      const slug = slugify(name);
      if (!slug || (await repository.categorySlugTaken(manager, slug))) {
        throw new CatalogError("Já existe uma categoria com este nome.");
      }
      const category = await repository.insertCategory(manager, {
        name,
        slug,
        heading: null,
        description: "",
      });
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "catalog.categoria_criada",
        entityType: "category",
        entityId: category.id,
        after: { name, slug },
      });
      return category;
    },

    /** Título e introdução da página da categoria na loja (SEO). */
    async updateCategoryPage(
      manager: EntityManager,
      actor: CurrentUser,
      id: string,
      input: { heading: string; description: string },
    ): Promise<void> {
      authorize(actor, ["ADMIN"]);
      const before = await repository.findCategory(manager, id);
      if (!before) throw new CatalogError("Categoria não encontrada.");
      const page = assertCategoryPage(input);
      await repository.updateCategoryPage(manager, id, page);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "catalog.categoria_alterada",
        entityType: "category",
        entityId: id,
        before: { heading: before.heading, description: before.description },
        after: page,
      });
    },

    async updateSettings(
      manager: EntityManager,
      actor: CurrentUser,
      settings: CatalogSettings,
    ) {
      authorize(actor, ["ADMIN"]);
      assertSettings(settings);
      const before = await repository.getSettings(manager);
      await repository.saveSettings(manager, settings);
      await recordAuditLog(manager, {
        actorId: actor.id,
        action: "catalog.configuracoes_alteradas",
        entityType: "catalog_settings",
        entityId: "1",
        before: { ...before },
        after: { ...settings },
      });
    },
  };
}

export type CatalogAdmin = ReturnType<typeof makeCatalogAdmin>;
